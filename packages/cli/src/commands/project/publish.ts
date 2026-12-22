import {
  AbortFlowError,
  BaseResolver,
  bundle,
  detectSpec,
  formatProblems,
  getTotals,
  isPlainObject,
  logger,
  pluralize,
  type Config,
  type Oas3Definition,
} from '@redocly/openapi-core';
import {
  createEmptyProject,
  createPublish,
  getPlatformCredentials,
  getPlatformUrl,
  getProjectStatus,
  listOrganizations,
  listProjects,
  PlatformApiError,
  PlatformConnectionError,
  waitForPublish,
  type PublishClientOptions,
  type ProjectStatusResponse,
  type PublishFile,
  type PublishResponse,
} from '@redocly/platform-integration';
import ignore, { type Ignore } from 'ignore';
import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import * as path from 'node:path';

import type { Entrypoint } from '../../types.js';
import {
  dumpBundle,
  formatPath,
  getAliasOverlays,
  sortTopLevelKeys,
} from '../../utils/miscellaneous.js';
import type { CommandArgs } from '../../wrapper.js';
import { linkOf, resolveProject, saveLink, withLinkHint, type ProjectSource } from './link.js';
import {
  apiFailure,
  failure,
  findRepositoryRoot,
  formatBuildError,
  loginRequired,
  projectField,
  readMode,
  resolveInput,
  sessionCheckFailure,
  type ErrorCode,
  type Failure,
  type OutputError,
  type ProjectField,
  type ProjectLink,
  type PublishInput,
} from './publish-common.js';
import { runGit } from './utils.js';

export type ProjectPublishArgv = {
  path?: string;
  prod?: boolean;
  project?: string;
  new?: boolean;
  wait?: boolean;
  format: 'stylish' | 'json';
};

const MAX_LISTED_FILES = 100;

// Never published, whatever the `.gitignore` files say. A matching folder is skipped as a whole.
const NEVER_PUBLISHED = [
  '.git',
  'node_modules',
  '.redocly',
  '.env',
  '.env.*',
  '*.pem',
  '*.key',
  '.DS_Store',
  '.npmrc',
  '.netrc',
  '.pypirc',
  'id_rsa*',
  'id_ed25519*',
  '*.p12',
  '*.pfx',
  'credentials.json',
  '*.kdbx',
];

const PUBLISH_STATES: Partial<
  Record<PublishResponse['status'], ProjectStatusResponse['publishState']>
> = {
  building: 'building',
  succeeded: 'published',
  failed: 'failed',
};

const FAILURE_CODES: Record<NonNullable<PublishResponse['failure']>['reason'], ErrorCode> = {
  build: 'BUILD_FAILED',
  checks: 'CHECKS_FAILED',
  deployment: 'DEPLOY_FAILED',
};

const BUNDLED_API_FILE = 'index.yaml';

// `humanAction` messages for the problems of the project create that only a person can fix.
const CREATE_ACTIONS: Partial<Record<string, string>> = {
  PROJECT_LIMIT_REACHED:
    'Ask the person to upgrade the plan or delete a project, or run again with `--project <organization>/<project>`.',
  PLAN_REQUIRED:
    'Ask the person to choose a plan for the organization, or run again with `--project <organization>/<project>`.',
};

const NAME_THE_PROJECT =
  'Name the project to publish to with `--project <organization>/<project>`. That publish saves the link in `.redocly/project.json`, so the next run needs no flag.';

type Upload = { files: PublishFile[]; skipped: string[]; apiTitle?: string };

// `created` is the project field of the new project, before its status is read.
type CreatedProject = { organization: string; project: string; created: ProjectField };

type PublishOutput = Partial<ReturnType<typeof publishFields>> & {
  ok: boolean;
  error?: OutputError;
  humanAction?: Failure['humanAction'];
  project?: ProjectField;
  projectCreated?: boolean;
  skipped?: { count: number; files: string[] };
};

// Exits 0 for `ok: true` and 1 otherwise.
export async function handleProjectPublish({
  argv,
  config,
  version,
}: CommandArgs<ProjectPublishArgv>) {
  const output = await publish(argv, config, version);

  printOutput(output, argv.format);

  if (!output.ok) {
    throw new AbortFlowError();
  }
}

async function publish(
  argv: ProjectPublishArgv,
  config: Config,
  version: string
): Promise<PublishOutput> {
  if (!argv.prod) {
    return failure(
      'PREVIEW_NOT_AVAILABLE',
      'Previews are not available yet. Run the command with `--prod` to publish to production.'
    );
  }

  if (argv.new && argv.project) {
    return failure(
      'INVALID_ARGUMENTS',
      '`--new` creates a project and `--project` names an existing one. Use only one of them.'
    );
  }

  const inputPath = argv.path ?? '.';
  const input = resolveInput(inputPath, config);
  if (!input) {
    return failure('INVALID_ARGUMENTS', `${inputPath} does not exist.`);
  }
  if (
    input.kind === 'folder' &&
    (input.folder === realpathSync(homedir()) || input.folder === path.parse(input.folder).root)
  ) {
    return failure(
      'NOT_A_DOCS_FOLDER',
      `${inputPath} is your home folder or the root of the file system, which is never published. Give the path of a docs folder.`
    );
  }
  const mode = await readMode(input.folder);
  if (typeof mode !== 'string') {
    return mode;
  }
  if (mode === 'git') {
    return failure(
      'GIT_CHECKOUT',
      'This folder is a clone of a Redocly project. Use `git push` and `redocly project pr create` instead.'
    );
  }

  const platformUrl = getPlatformUrl(config);
  const source = argv.new ? undefined : await resolveProject(argv.project, input, platformUrl);
  if (source && 'ok' in source) {
    return source;
  }
  const credentials = await getPlatformCredentials(platformUrl, version).catch(sessionCheckFailure);
  if (!credentials) {
    return loginRequired(platformUrl);
  }
  if ('ok' in credentials) {
    return credentials;
  }

  const upload = input.api ? await bundleApi(input.api, config) : await readFolder(input.folder);
  if (!('files' in upload)) {
    return upload;
  }
  if (upload.files.length === 0) {
    return failure(
      'NOTHING_TO_PUBLISH',
      'The folder has no file to publish: its .gitignore files and the files that are never published exclude all of them.'
    );
  }

  const options = { platformUrl, version, ...credentials };
  const target = source ?? (await createProject(input, upload.apiTitle, argv.new, options));
  if ('ok' in target) {
    return target;
  }
  const created = 'created' in target ? target.created : undefined;
  const projectCreated = created ? true : undefined;
  let result: PublishResponse | undefined;
  try {
    const status = await getProjectStatus({
      ...options,
      organization: target.organization,
      project: target.project,
      command: 'project publish',
    });
    const ids = { organization: status.organizationId, project: status.projectId };

    logger.info(`Publishing ${upload.files.length} files to ${status.projectSlug}.\n`);
    result = await createPublish({ ...options, ...ids, files: upload.files });
    const link = linkOfRun(target, input, status, platformUrl);
    if (argv.wait) {
      logger.info(`Waiting for the build of commit ${result.commitSha}.\n`);
      result = await waitForPublish({ ...options, ...ids, publish: result });
    }
    const projectFlag =
      link.kind === 'none' ? ` --project ${status.organizationSlug}/${status.projectSlug}` : '';
    const statusCommand = `redocly project status${argv.path ? ` ${argv.path}` : ''}${projectFlag}`;
    const error = argv.wait ? outcomeError(result, statusCommand) : undefined;

    return {
      ok: !error,
      error,
      ...publishFields(result, input.api),
      project: projectField(status, platformUrl, link),
      projectCreated,
      skipped: {
        count: upload.skipped.length,
        files: upload.skipped.slice(0, MAX_LISTED_FILES),
      },
    };
  } catch (error) {
    if (!(error instanceof PlatformApiError || error instanceof PlatformConnectionError)) {
      throw error;
    }
    return {
      ...withLinkHint(apiFailure(error, credentials, platformUrl), source),
      publishId: result?.id,
      commitSha: result?.commitSha,
      project: created,
      projectCreated,
    };
  }
}

// The link that the create wrote, else the link that a publish with `--project` writes for an input
// with no link, else the link of the input.
function linkOfRun(
  target: ProjectSource | CreatedProject,
  input: PublishInput,
  status: ProjectStatusResponse,
  platformUrl: string
): ProjectLink {
  if ('created' in target) {
    return target.created.link;
  }
  if (target.fromFlag && !target.link) {
    return saveLink(input, status, platformUrl);
  }
  return linkOf(target, status, input);
}

// Creates a project in the only organization of the session and links the input to it before the
// upload. Without `isNew`, only when that organization has no project that the session can see.
// An API key never creates a project.
async function createProject(
  input: PublishInput,
  apiTitle: string | undefined,
  isNew: boolean | undefined,
  options: PublishClientOptions
): Promise<CreatedProject | Failure> {
  if ('apiKey' in options) {
    return isNew
      ? failure(
          'NOT_ALLOWED',
          'An API key cannot create a project. Unset REDOCLY_AUTHORIZATION and create the project with `redocly login`.',
          {
            type: 'confirm',
            message:
              'Ask the person to unset REDOCLY_AUTHORIZATION and run `redocly login` in a terminal, then run this command again.',
          }
        )
      : failure('PROJECT_REQUIRED', NAME_THE_PROJECT);
  }
  try {
    const organizations = await listOrganizations(options);
    if (organizations.length !== 1) {
      return failure(
        'PROJECT_REQUIRED',
        `Your login has ${organizations.length} organizations, and the CLI creates a project only when there is one. ${NAME_THE_PROJECT}`
      );
    }
    const [organization] = organizations;
    if (
      !isNew &&
      (await listProjects({ ...options, organization: organization.id, limit: 1 })).length > 0
    ) {
      return failure(
        'PROJECT_REQUIRED',
        `${organization.slug} already has projects. To create a new one, run again with \`--new\`. ${NAME_THE_PROJECT}`
      );
    }

    const project = await createEmptyProject({
      ...options,
      organization: organization.id,
      name: apiTitle || (input.folder && path.basename(input.folder)),
    });
    logger.info(`Created the project ${organization.slug}/${project.slug}.\n`);
    const fields = {
      organizationId: organization.id,
      organizationSlug: organization.slug,
      projectId: project.id,
      projectSlug: project.slug,
      gitConnected: false,
    };
    const link = saveLink(input, fields, options.platformUrl);
    return {
      organization: organization.id,
      project: project.id,
      created: projectField(fields, options.platformUrl, link),
    };
  } catch (error) {
    if (!(error instanceof PlatformApiError || error instanceof PlatformConnectionError)) {
      throw error;
    }
    const output = apiFailure(error, options, options.platformUrl);
    const action = CREATE_ACTIONS[output.error.code];
    return action ? { ...output, humanAction: { type: 'confirm', message: action } } : output;
  }
}

async function bundleApi(api: Entrypoint, config: Config): Promise<Upload | Failure> {
  const bundleFailure = (message: string) =>
    failure('BUNDLE_FAILED', `${formatPath(api.path)} does not bundle: ${message}`);
  const aliasConfig = config.forAlias(api.alias);
  const externalRefResolver = new BaseResolver(aliasConfig.resolve);
  const document = await externalRefResolver.resolveDocument(null, api.path, true);
  if (document instanceof Error) {
    return bundleFailure(document.message);
  }
  if (!isPlainObject(document.parsed)) {
    return failure(
      'BUNDLE_FAILED',
      `${formatPath(api.path)} is not an OpenAPI, AsyncAPI or Arazzo description. To publish a docs folder, give the path of the folder.`
    );
  }
  try {
    if (detectSpec(document.parsed) === 'overlay1') {
      return failure(
        'BUNDLE_FAILED',
        `${formatPath(api.path)} is an Overlay, not an OpenAPI, AsyncAPI or Arazzo description.`
      );
    }
  } catch (error) {
    return bundleFailure(error instanceof Error ? error.message : String(error));
  }

  const result = await bundle({
    doc: document,
    externalRefResolver,
    config: aliasConfig,
    overlays: getAliasOverlays(aliasConfig),
  }).catch((error: Error) => error);
  if (result instanceof Error) {
    return bundleFailure(result.message);
  }
  const totals = getTotals(result.problems);
  // Not `lint`, so the problems go to stderr and `--format json` keeps one object on stdout.
  formatProblems(result.problems, { totals });
  if (totals.errors > 0) {
    return bundleFailure(
      `${totals.errors} ${pluralize('error', totals.errors)}, printed above with their locations.`
    );
  }
  // `sortTopLevelKeys` takes every kind of API description; the cast only satisfies its parameter type.
  const definition = sortTopLevelKeys(result.bundle.parsed as Oas3Definition);
  const content = dumpBundle(definition, 'yaml');

  return {
    files: [{ path: BUNDLED_API_FILE, read: () => Buffer.from(content) }],
    skipped: [],
    apiTitle: definition.info?.title,
  };
}

// Leaves out what the `.gitignore` files exclude, from the repository root down, what
// `.git/info/exclude` excludes, and NEVER_PUBLISHED. `skipped` does not list the `.redocly` folders
// of the project link.
async function readFolder(folder: string): Promise<Upload> {
  const repositoryRoot = findRepositoryRoot(folder);
  const root = repositoryRoot ?? folder;
  const rules = ignore().add(NEVER_PUBLISHED);
  if (repositoryRoot) {
    // Git resolves the path also in a worktree, where `.git` is a file.
    const exclude = await runGit(['-C', root, 'rev-parse', '--git-path', 'info/exclude'], {
      capture: true,
    });
    if (exclude.code === 0) {
      addIgnoreFile(rules, path.resolve(root, exclude.output), '');
    }
  }
  const files: string[] = [];
  const skipped: string[] = [];

  const visit = (rootRelative: string, folderRelative: string) => {
    addIgnoreFile(rules, path.join(root, rootRelative, '.gitignore'), rootRelative);
    for (const entry of readdirSync(path.join(root, rootRelative), { withFileTypes: true })) {
      const filePath = path.posix.join(folderRelative, entry.name);
      const rulePath = path.posix.join(rootRelative, entry.name);
      const isIgnored = rules.ignores(entry.isDirectory() ? `${rulePath}/` : rulePath);

      if (entry.isDirectory() && !isIgnored) {
        visit(rulePath, filePath);
      } else if (entry.isFile() && !isIgnored) {
        files.push(filePath);
      } else if (!(entry.isDirectory() && entry.name === '.redocly')) {
        skipped.push(entry.isDirectory() ? `${filePath}/` : filePath);
      }
    }
  };
  // The `.gitignore` files above the folder apply too.
  let rootRelative = '';
  for (const segment of path.relative(root, folder).split(path.sep).filter(Boolean)) {
    addIgnoreFile(rules, path.join(root, rootRelative, '.gitignore'), rootRelative);
    rootRelative = path.posix.join(rootRelative, segment);
  }
  visit(rootRelative, '');

  if (skipped.length > 0) {
    logger.info(`Skipped ${skipped.length} files: ${skipped.slice(0, 10).join(', ')}\n`);
  }

  return {
    files: files.map((file) => ({ path: file, read: () => readFileSync(path.join(folder, file)) })),
    skipped,
  };
}

// `base` is the folder that the patterns of `file` are relative to, from the root of the rules.
function addIgnoreFile(rules: Ignore, file: string, base: string) {
  if (!existsSync(file)) {
    return;
  }

  // NEVER_PUBLISHED comes again after each file, so that no negation in it applies.
  rules.add(scopePatterns(readFileSync(file, 'utf8'), base)).add(NEVER_PUBLISHED);
}

// The patterns of an ignore file relative to `base`, made relative to the root of the rules.
function scopePatterns(content: string, base: string): string[] {
  return content.split(/\r?\n/).map((line) => {
    if (!base || !line.trim() || line.startsWith('#')) {
      return line;
    }
    const negation = line.startsWith('!') ? '!' : '';
    const pattern = line.slice(negation.length);
    // As in Git, a pattern with a slash before its end is relative to its `.gitignore`, and any
    // other pattern matches at any depth below it.
    return pattern.slice(0, -1).includes('/')
      ? `${negation}${base}/${pattern.startsWith('/') ? pattern.slice(1) : pattern}`
      : `${negation}${base}/**/${pattern}`;
  });
}

// The build reports `index.yaml`, the bundle. A line of the bundle is not a line of the input, because
// bundling reorders the keys, drops the comments and writes the YAML again.
function publishFields(publish: PublishResponse, api: Entrypoint | undefined) {
  return {
    publishId: publish.id,
    target: publish.target,
    publishState: PUBLISH_STATES[publish.status],
    siteUrl: publish.siteUrl,
    commitSha: publish.commitSha,
    hasChanges: publish.hasChanges,
    buildUrl: publish.buildUrl ?? undefined,
    buildErrors: publish.buildErrors?.map((buildError) =>
      api && buildError.file === BUNDLED_API_FILE
        ? { ...buildError, file: formatPath(api.path), line: null }
        : buildError
    ),
    buildErrorCount: publish.buildErrorCount,
  };
}

function outcomeError(publish: PublishResponse, statusCommand: string): OutputError | undefined {
  if (publish.status === 'building') {
    return {
      code: 'WAIT_TIMEOUT',
      message: `The build of commit ${publish.commitSha} did not finish in 10 minutes. Run \`${statusCommand}\` and compare the commitSha.`,
    };
  }
  if (publish.status === 'superseded') {
    return {
      code: 'PUBLISH_SUPERSEDED',
      message: `A newer commit replaced this one before it went live. Run \`${statusCommand}\`.`,
    };
  }
  if (publish.status === 'failed') {
    return {
      code: (publish.failure && FAILURE_CODES[publish.failure.reason]) ?? 'BUILD_FAILED',
      message: publish.failure?.message ?? 'The publish failed.',
    };
  }
  return undefined;
}

function printOutput(output: PublishOutput, format: ProjectPublishArgv['format']) {
  if (format === 'json') {
    logger.output(`${JSON.stringify(output)}\n`);
    return;
  }

  if (output.error) {
    logger.error(`${output.error.message}\n`);
    for (const buildError of output.buildErrors ?? []) {
      logger.error(formatBuildError(buildError));
    }
    return;
  }

  logger.output(
    output.publishState === 'published'
      ? `Published to ${output.siteUrl}\n`
      : `Publish started. The site at ${output.siteUrl} updates when the build ends.\n`
  );
}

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
  canRequestGitHubIdToken,
  createEmptyProject,
  createPublish,
  getPlatformCredentials,
  getPlatformUrl,
  getProjectStatus,
  listOrganizations,
  listProjects,
  PlatformApiError,
  PlatformConnectionError,
  readTemporaryProject,
  RedoclyOAuthClient,
  waitForPublish,
  type OrganizationResponse,
  type ProjectResponse,
  type PublishClientOptions,
  type ProjectStatusResponse,
  type PublishFile,
  type PublishResponse,
  type TemporaryProject,
} from '@redocly/platform-integration';
import ignore, { type Ignore } from 'ignore';
import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import * as path from 'node:path';

import type { Entrypoint } from '../../types.js';
import { REDOCLY_HOME_FOLDER } from '../../utils/constants.js';
import {
  dumpBundle,
  formatPath,
  getAliasOverlays,
  isInteractiveEnvironment,
  promptUser,
  sortTopLevelKeys,
} from '../../utils/miscellaneous.js';
import type { CommandArgs } from '../../wrapper.js';
import { linkOf, resolveProject, saveLink, withLinkHint, type ProjectSource } from './link.js';
import {
  apiFailure,
  credentialsFailure,
  failure,
  findRepositoryRoot,
  formatBuildError,
  loginRequired,
  projectField,
  readMode,
  residencyFailure,
  resolveInput,
  runOptions,
  type ErrorCode,
  type Failure,
  type OutputError,
  type ProjectChoice,
  type ProjectField,
  type ProjectLink,
  type PublishInput,
} from './publish-common.js';
import {
  createProjectOf,
  isExpired,
  readLease,
  storagePathOf,
  toAnonymousOutput,
} from './temporary-project.js';
import { runGit } from './utils.js';

export type ProjectPublishArgv = {
  path?: string;
  prod?: boolean;
  project?: string;
  new?: boolean;
  org?: string;
  wait?: boolean;
  residency?: string;
  config?: string;
  format: 'stylish' | 'json';
};

const MAX_LISTED_FILES = 100;
const MAX_LISTED_PROJECTS = 50;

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
  'Name the project to publish to with `--project <organization>/<project>`. That publish saves the link in `.redocly/project.json`, so the next run needs no `--project`.';

type ListedProject = ProjectResponse & { organizationSlug: string };

type Upload = { files: PublishFile[]; skipped: string[]; apiTitle?: string };

// `created` is the project field of the new project, before its status is read.
type CreatedProject = { organization: string; project: string; created: ProjectField };

type TemporaryTarget = { organization: string; project: string; temporary: TemporaryProject };

type PublishDetails = ReturnType<typeof publishFields> & {
  project: ProjectField;
  projectCreated?: boolean;
  replacedExpiredProject?: boolean;
  claimUrl?: string;
  expiresAt?: string;
  skipped: { count: number; files: string[] };
};

type PublishOutput = ({ ok: true } & PublishDetails) | (Failure & Partial<PublishDetails>);

// Exits 0 for `ok: true` and 1 otherwise.
export async function handleProjectPublish({
  argv,
  config,
  version,
}: CommandArgs<ProjectPublishArgv>) {
  const output = await publish(argv, config, version).catch(residencyFailure);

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
  if (argv.new && argv.project) {
    return failure(
      'INVALID_ARGUMENTS',
      '`--new` creates a project and `--project` names an existing one. Use only one of them.'
    );
  }
  if (argv.org !== undefined && !argv.new) {
    return failure(
      'INVALID_ARGUMENTS',
      '`--org` names the organization of a new project. Use it only with `--new`.'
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
  if (
    input.kind === 'folder' &&
    `${input.folder}${path.sep}`.startsWith(
      path.join(realpathSync(homedir()), REDOCLY_HOME_FOLDER, path.sep)
    )
  ) {
    return failure(
      'NOT_A_DOCS_FOLDER',
      `${inputPath} holds the private data of Redocly CLI, which is never published. Give the path of a docs folder.`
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

  const platformUrl = getPlatformUrl(config, argv.residency);
  const source = argv.new ? undefined : await resolveProject(argv.project, input, platformUrl);
  if (source && 'ok' in source) {
    return source;
  }
  const credentials = await getPlatformCredentials(
    platformUrl,
    version,
    source && {
      organization: source.organization,
      project: source.project,
      command: 'project publish',
    }
  ).catch(credentialsFailure);
  if (!credentials) {
    const isAnonymous =
      !source &&
      !argv.new &&
      !argv.prod &&
      !canRequestGitHubIdToken() &&
      (await new RedoclyOAuthClient(version).getAuthState(platformUrl)).status === 'signed-out';
    return isAnonymous
      ? publishAnonymously(argv, input, config, { platformUrl, version })
      : noCredentials(argv, source, platformUrl);
  }
  if ('ok' in credentials) {
    return withLinkHint(credentials, source);
  }
  const options = { platformUrl, version, ...credentials };
  const claimed = source || argv.new ? undefined : await findClaimedProject(input, options);
  if (claimed && 'ok' in claimed) {
    return claimed;
  }
  if (!argv.prod) {
    return failure(
      'PREVIEW_NOT_AVAILABLE',
      'Previews are not available yet. Run the command with `--prod` to publish to production.'
    );
  }

  const upload = await readUpload(input, config);
  if ('ok' in upload) {
    return upload;
  }
  const target = source ?? claimed ?? (await chooseProject(argv, input, upload.apiTitle, options));
  if ('ok' in target) {
    return target;
  }
  return publishUpload(argv, input, upload, target, options);
}

// The project that the temporary project of the input became after a claim. `CLAIM_REQUIRED` while a
// person can still claim it; undefined when it expired or the input has none.
async function findClaimedProject(
  input: PublishInput,
  { platformUrl, version }: { platformUrl: string; version: string }
): Promise<ProjectSource | Failure | undefined> {
  const temporary = readTemporaryProject(storagePathOf(input), platformUrl);
  if (!temporary) {
    return undefined;
  }
  const lease = await readLease(temporary, { platformUrl, version, command: 'project publish' });
  if ('ok' in lease) {
    return lease;
  }
  switch (lease.state) {
    case 'live':
      return failure(
        'CLAIM_REQUIRED',
        `This input is published to the temporary site ${lease.status.siteUrl} until ${temporary.expiresAt}. Claim it at ${temporary.claimUrl} to publish to it with your account, or run again with \`--prod\` and either \`--new\` or \`--project <organization>/<project>\`.`,
        {
          type: 'open-url',
          message:
            'Ask the person to open the link and claim the site, then run this command again with `--prod`.',
          url: temporary.claimUrl,
        }
      );
    case 'claimed':
      return {
        organization: lease.organizationId,
        project: lease.projectId,
        fromLink: false,
        link: undefined,
      };
    case 'expired':
      return undefined;
  }
}

// Publishes to the temporary project of the input. Creates one when the input has none or when it
// expired.
async function publishAnonymously(
  argv: ProjectPublishArgv,
  input: PublishInput,
  config: Config,
  options: { platformUrl: string; version: string }
): Promise<PublishOutput> {
  if (process.env.CI) {
    return failure(
      'ANONYMOUS_IN_CI',
      'A CI job cannot publish with no account. Set the REDOCLY_AUTHORIZATION environment variable to an API key, and name the project with `--project <organization>/<project>` and `--prod`.'
    );
  }
  const { platformUrl } = options;
  const upload = await readUpload(input, config);
  if ('ok' in upload) {
    return upload;
  }
  const publishTo = async (temporary: TemporaryProject) => {
    const { organizationId: organization, projectId: project, apiKey } = temporary;
    const target = { organization, project, temporary };
    return publishUpload(argv, input, upload, target, { ...options, apiKey });
  };

  const stored = readTemporaryProject(storagePathOf(input), platformUrl);
  if (stored) {
    const output = await publishTo(stored);
    if (output.ok) {
      return output;
    }
    if (!isExpired(output)) {
      return toAnonymousOutput(output, platformUrl);
    }
  }
  const temporary = await createProjectOf(input, options);
  if ('ok' in temporary) {
    return temporary;
  }
  const output = await publishTo(temporary);
  return {
    ...(output.ok ? output : toAnonymousOutput(output, platformUrl)),
    projectCreated: true,
    replacedExpiredProject: stored && true,
  };
}

async function readUpload(input: PublishInput, config: Config): Promise<Upload | Failure> {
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
  const configFile = upload.skipped.find((file) =>
    ['redocly.yaml', 'redocly.yml'].includes(path.basename(file).toLowerCase())
  );
  if (configFile) {
    return failure(
      'CONFIG_NOT_UPLOADED',
      `${configFile} is a symbolic link or is ignored by Git, so it is not uploaded, and the site would not have its settings, such as the access rules. Make it a regular file that Git does not ignore, then run this command again.`
    );
  }
  return upload;
}

async function publishUpload(
  argv: ProjectPublishArgv,
  input: PublishInput,
  upload: Upload,
  target: ProjectSource | CreatedProject | TemporaryTarget,
  options: PublishClientOptions
): Promise<PublishOutput> {
  const { platformUrl } = options;
  const temporary = 'temporary' in target ? target.temporary : undefined;
  const claim = temporary && { claimUrl: temporary.claimUrl, expiresAt: temporary.expiresAt };
  const projectCreated = 'created' in target ? true : undefined;
  let project = 'created' in target ? target.created : undefined;
  let result: PublishResponse | undefined;
  try {
    const status = await getProjectStatus({
      ...options,
      organization: target.organization,
      project: target.project,
      command: 'project publish',
    });
    const ids = { organization: status.organizationId, project: status.projectId };
    if (temporary) {
      project = projectField(status, platformUrl, { kind: 'temporary' });
    }

    const rules = ignore().add(status.contentRules ?? []);
    const files = upload.files.filter((file) => !rules.ignores(file.path));
    const notContent = upload.files.map((file) => file.path).filter((file) => rules.ignores(file));
    logNotContent(notContent);
    if (files.length === 0) {
      return {
        ...failure(
          'NOTHING_TO_PUBLISH',
          'The folder has no content to publish. With no account, only content that Git does not ignore is published, such as Markdown, API descriptions and images.'
        ),
        ...claim,
        project,
        projectCreated,
        skipped: skippedField([...upload.skipped, ...notContent]),
      };
    }

    logger.info(`Publishing ${files.length} files to ${status.projectSlug}.\n`);
    result = await createPublish({ ...options, ...ids, files });
    const { skippedFiles = [], skippedFileCount = skippedFiles.length } = result;
    logNotContent(skippedFiles, skippedFileCount);
    const skipped = skippedField(
      [...upload.skipped, ...notContent, ...skippedFiles],
      skippedFileCount - skippedFiles.length
    );
    const link = linkOfRun(target, input, status, platformUrl);
    if (argv.wait) {
      logger.info(`Waiting for the build of commit ${result.commitSha}.\n`);
      result = await waitForPublish({ ...options, ...ids, publish: result });
    }
    const projectFlag =
      link.kind === 'none' ? ` --project ${status.organizationSlug}/${status.projectSlug}` : '';
    const statusCommand = `redocly project status${argv.path ? ` ${argv.path}` : ''}${projectFlag}${runOptions(argv)}`;
    const error =
      argv.wait || result.status !== 'building' ? outcomeError(result, statusCommand) : undefined;

    const details: PublishDetails = {
      ...publishFields(result, input.api, temporary !== undefined),
      ...claim,
      project: projectField(status, platformUrl, link),
      projectCreated,
      skipped,
    };
    return error ? { ok: false, error, ...details } : { ok: true, ...details };
  } catch (error) {
    if (!(error instanceof PlatformApiError || error instanceof PlatformConnectionError)) {
      throw error;
    }
    const output = apiFailure(error, options, platformUrl);
    return {
      ...withLinkHint(output, 'fromLink' in target ? target : undefined),
      publishId: result?.id,
      commitSha: result?.commitSha,
      ...(output.error.code !== 'PROJECT_CLAIMED' && claim),
      project,
      projectCreated,
    };
  }
}

// A GitHub Actions job can sign in only to a project that it names.
function noCredentials(
  argv: ProjectPublishArgv,
  source: ProjectSource | undefined,
  platformUrl: string
): Failure {
  if (argv.new && process.env.GITHUB_ACTIONS === 'true') {
    return failure(
      'NOT_ALLOWED',
      'A GitHub Actions job cannot create a project. Name an existing one with `--project <organization>/<project>`.'
    );
  }
  return !source && canRequestGitHubIdToken()
    ? failure('PROJECT_REQUIRED', NAME_THE_PROJECT)
    : loginRequired(platformUrl);
}

// `temporary` for a temporary project, else the link that the create wrote, else the link that a publish
// to a named, picked or claimed project writes for an input with no link, else the link of the input.
function linkOfRun(
  target: ProjectSource | CreatedProject | TemporaryTarget,
  input: PublishInput,
  status: ProjectStatusResponse,
  platformUrl: string
): ProjectLink {
  if ('temporary' in target) {
    return { kind: 'temporary' };
  }
  if ('created' in target) {
    return target.created.link;
  }
  if (!target.fromLink && !target.link) {
    return saveLink(input, status, platformUrl);
  }
  return linkOf(target, status, input);
}

// The project for an input with no link: a new one, or the one that the person picks in the terminal.
// An API key never creates a project.
async function chooseProject(
  argv: ProjectPublishArgv,
  input: PublishInput,
  apiTitle: string | undefined,
  options: PublishClientOptions
): Promise<ProjectSource | CreatedProject | Failure> {
  if ('apiKey' in options) {
    return argv.new
      ? failure(
          'NOT_ALLOWED',
          `An API key cannot create a project. Unset REDOCLY_AUTHORIZATION and create the project with \`redocly login --residency ${options.platformUrl}\`.`,
          {
            type: 'confirm',
            message: `Ask the person to unset REDOCLY_AUTHORIZATION and run \`redocly login --residency ${options.platformUrl}\` in a terminal, then run this command again.`,
          }
        )
      : failure('PROJECT_REQUIRED', NAME_THE_PROJECT);
  }
  let organizations: OrganizationResponse[] = [];
  try {
    organizations = await listOrganizations(options);
    const choice = await askForProject(argv, organizations, options);
    if (!('id' in choice)) {
      return choice;
    }

    const project = await createEmptyProject({
      ...options,
      organization: choice.id,
      name: apiTitle || (input.folder && path.basename(input.folder)),
    });
    logger.info(`Created the project ${choice.slug}/${project.slug}.\n`);
    const fields = {
      organizationId: choice.id,
      organizationSlug: choice.slug,
      projectId: project.id,
      projectSlug: project.slug,
      gitConnected: false,
    };
    const link = saveLink(input, fields, options.platformUrl);
    return {
      organization: choice.id,
      project: project.id,
      created: projectField(fields, options.platformUrl, link),
    };
  } catch (error) {
    if (!(error instanceof PlatformApiError || error instanceof PlatformConnectionError)) {
      throw error;
    }
    const output = apiFailure(error, options, options.platformUrl);
    const action = CREATE_ACTIONS[output.error.code];
    if (!action) {
      return output;
    }
    return {
      ...output,
      humanAction: { type: 'confirm', message: action },
      projects:
        output.error.code === 'PROJECT_LIMIT_REACHED'
          ? await listNewestProjects(organizations, options)
              .then((projects) => projects.map(toProjectChoice))
              .catch(() => undefined)
          : undefined,
    };
  }
}

// The organization to create a project in, or an existing project. Asks only in a terminal outside CI,
// and only when the login has projects or several organizations.
async function askForProject(
  argv: ProjectPublishArgv,
  organizations: OrganizationResponse[],
  options: PublishClientOptions
): Promise<OrganizationResponse | ProjectSource | Failure> {
  if (organizations.length === 0) {
    return failure(
      'PROJECT_REQUIRED',
      `Your login has no organization to create a project in. ${NAME_THE_PROJECT}`
    );
  }
  const organization =
    argv.org === undefined && organizations.length === 1
      ? organizations[0]
      : organizations.find(({ slug }) => slug === argv.org);
  if (argv.org !== undefined && !organization) {
    return failure(
      'INVALID_ARGUMENTS',
      `Your login has no organization \`${argv.org}\`. Use one of: ${organizations.map(({ slug }) => slug).join(', ')}.`
    );
  }

  const projects = argv.new ? [] : await listNewestProjects(organizations, options);
  if (organization && projects.length === 0) {
    return organization;
  }
  const isInteractive =
    argv.format !== 'json' && process.stdout.isTTY && isInteractiveEnvironment();
  if (!isInteractive) {
    const organizationChoices = organizations.map(({ slug, name }) => ({ slug, name }));
    if (argv.new) {
      const nextRun = 'run again with `--new --org <organization>`';
      return {
        ...failure(
          'CHOOSE_PROJECT',
          `No organization is named for the new project. Choose one and ${nextRun}.`,
          {
            type: 'choose',
            message: `Ask the person which organization the new project is for, then ${nextRun}.`,
          }
        ),
        organizations: organizationChoices,
      };
    }
    const nextRun = `run again with \`--project <organization>/<project>\`, or with \`--new${organization ? '' : ' --org <organization>'}\` to create a project`;
    return {
      ...failure('CHOOSE_PROJECT', `No project is named or linked. Choose one and ${nextRun}.`, {
        type: 'choose',
        message: `Ask the person which project to publish to, then ${nextRun}. \`projects\` lists at most the ${MAX_LISTED_PROJECTS} newest.`,
      }),
      organizations: organizationChoices,
      projects: projects.map(toProjectChoice),
    };
  }

  const canceled = failure('CHOOSE_PROJECT', 'No project was chosen. Nothing was published.');
  if (projects.length > 0) {
    const limitNote =
      projects.length === MAX_LISTED_PROJECTS
        ? ` This list has the ${MAX_LISTED_PROJECTS} newest projects. To publish to an older one, run again with \`--project <organization>/<project>\`.`
        : '';
    const index = await pickOption(`Which project do you want to publish to?${limitNote}`, [
      'Create a new project',
      ...projects.map(toProjectChoice).map(({ project, name }) => `${project} (${name})`),
    ]);
    if (index === undefined) {
      return canceled;
    }
    if (index > 0) {
      const { organizationSlug, slug } = projects[index - 1];
      return { organization: organizationSlug, project: slug, fromLink: false, link: undefined };
    }
  }
  if (organization) {
    return organization;
  }
  const index = await pickOption(
    'Which organization is the new project for?',
    organizations.map(({ slug, name }) => `${slug} (${name})`)
  );
  return index === undefined ? canceled : organizations[index];
}

// The newest projects of all the organizations. When one of several organizations refuses this login,
// for example because it needs another sign-in method, a warning takes the place of its projects.
async function listNewestProjects(
  organizations: OrganizationResponse[],
  options: PublishClientOptions
): Promise<ListedProject[]> {
  const lists = await Promise.all(
    organizations.map(async (organization) => {
      try {
        const projects = await listProjects({
          ...options,
          organization: organization.id,
          limit: MAX_LISTED_PROJECTS,
        });
        return projects.map((project) => ({ ...project, organizationSlug: organization.slug }));
      } catch (error) {
        if (organizations.length > 1 && error instanceof PlatformApiError && error.status === 403) {
          logger.warn(`The projects of ${organization.slug} are not listed. ${error.message}\n`);
          return [];
        }
        throw error;
      }
    })
  );

  // The IDs sort by the time of creation, as in the project list of the platform.
  return lists
    .flat()
    .sort((first, second) => (first.id < second.id ? 1 : -1))
    .slice(0, MAX_LISTED_PROJECTS);
}

function toProjectChoice({ organizationSlug, slug, name }: ListedProject): ProjectChoice {
  return { project: `${organizationSlug}/${slug}`, name };
}

// The index of the option that the person picks, or undefined after Ctrl+C.
async function pickOption(question: string, options: string[]): Promise<number | undefined> {
  logger.info(`${question}\n`);
  options.forEach((option, index) => logger.info(`  ${index + 1}. ${option}\n`));
  for (;;) {
    const answer = await promptUser(`Type a number from 1 to ${options.length}`);
    if (answer === undefined) {
      return undefined;
    }
    const index = Number(answer) - 1;
    if (options[index]) {
      return index;
    }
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

function logNotContent(files: string[], count = files.length) {
  if (count > 0) {
    logger.info(
      `Skipped ${count} files: ${files.slice(0, 10).join(', ')}\nWith no account, only content is published, such as Markdown, API descriptions and images. Other files need an account.\n`
    );
  }
}

function skippedField(files: string[], unlistedCount = 0) {
  return { count: files.length + unlistedCount, files: files.slice(0, MAX_LISTED_FILES) };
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
function publishFields(
  publish: PublishResponse,
  api: Entrypoint | undefined,
  isTemporary: boolean
) {
  return {
    publishId: publish.id,
    target: isTemporary ? undefined : publish.target,
    publishState:
      isTemporary && publish.status === 'succeeded' ? 'temporary' : PUBLISH_STATES[publish.status],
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
      message: `The build was canceled, or a newer publish replaced it. Run \`${statusCommand}\`, then publish again if you still need this version.`,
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

  if (!output.ok) {
    logger.error(`${output.error.message}\n`);
    if (output.error.retryAfterSeconds) {
      const minutes = Math.ceil(output.error.retryAfterSeconds / 60);
      const action =
        output.error.code === 'LOGIN_REQUIRED' ? 'publish with no account again' : 'try again';
      logger.error(`You can ${action} in ${minutes} ${pluralize('minute', minutes)}.\n`);
    }
    if (output.organizations) {
      logger.error(`Organizations: ${output.organizations.map(({ slug }) => slug).join(', ')}\n`);
    }
    if (output.projects?.length) {
      logger.error(`Projects: ${output.projects.map(({ project }) => project).join(', ')}\n`);
    }
    for (const buildError of output.buildErrors ?? []) {
      logger.error(formatBuildError(buildError));
    }
    return;
  }

  logger.output(
    output.publishState === 'building'
      ? `Publish started. The site at ${output.siteUrl} updates when the build ends.\n`
      : `Published to ${output.siteUrl}\n`
  );
  if (output.replacedExpiredProject) {
    logger.output('The earlier temporary project expired, so this site has a new address.\n');
  }
  if (output.claimUrl) {
    logger.output(
      `The site is temporary. To keep it after ${output.expiresAt}, claim it at ${output.claimUrl}\n`
    );
  }
}

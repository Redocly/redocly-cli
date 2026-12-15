import { bundle, logger, type Config, type Oas3Definition } from '@redocly/openapi-core';
import {
  createPublish,
  findProjectBySlug,
  getPlatformCredentials,
  getPlatformUrl,
  waitForPublish,
  type ProjectStatusResponse,
  type PublishFile,
  type PublishResponse,
} from '@redocly/platform-integration';
import ignore, { type Ignore } from 'ignore';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import * as path from 'node:path';

import type { Entrypoint } from '../../types.js';
import { dumpBundle, formatPath, sortTopLevelKeys } from '../../utils/miscellaneous.js';
import { getAnonymousId } from '../../utils/telemetry.js';
import { CommandExitError, type CommandArgs } from '../../wrapper.js';
import {
  apiFailure,
  DENIED_NAME,
  formatBuildError,
  isInGitRepository,
  isProjectClone,
  loginRequired,
  PublishFailure,
  resolveInput,
  type ErrorCode,
  type OutputError,
  type ProjectField,
} from './publish-common.js';
import { runGit } from './utils.js';

export type ProjectPublishArgv = {
  path?: string;
  prod?: boolean;
  project?: string;
  wait?: boolean;
  json?: boolean;
};

const MAX_LISTED_FILES = 100;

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

// The name of the bundled API description in the snapshot of a single-file publish.
const BUNDLED_API_FILE = 'index.yaml';

// The result fields of the CLI contract that are known when the command ends.
type PublishFields = Partial<ReturnType<typeof publishFields>> & {
  skipped?: { count: number; files: string[] };
  project?: ProjectField;
};

type PublishOutput = PublishFields & {
  ok: boolean;
  error?: OutputError;
  humanAction?: PublishFailure['details']['humanAction'];
};

// Uploads a docs folder, or a single API description bundled into `index.yaml`, as a full snapshot
// to production, and with `--wait` follows the build.
// The exit code is 0 for `ok: true`, 2 when a person must act, and 1 otherwise.
export async function handleProjectPublish({
  argv,
  config,
  version,
}: CommandArgs<ProjectPublishArgv>) {
  const fields: PublishFields = {};
  let output: PublishOutput;

  try {
    await publish(argv, config, version, fields);
    output = { ok: true, ...fields };
  } catch (error) {
    if (!(error instanceof PublishFailure)) throw error;
    output = {
      ok: false,
      error: error.outputError,
      humanAction: error.details.humanAction,
      ...fields,
    };
  }

  printOutput(output, argv.json);

  const exitCode = output.ok ? 0 : output.humanAction ? 2 : 1;
  if (exitCode !== 0) {
    throw new CommandExitError(exitCode);
  }
}

// Adds the result fields to `fields` as soon as they are known, so that a failure reports them too.
async function publish(
  argv: ProjectPublishArgv,
  config: Config,
  version: string,
  fields: PublishFields
) {
  if (!argv.prod) {
    throw new PublishFailure(
      'PREVIEW_NOT_AVAILABLE',
      'Previews are not available yet. Run the command with `--prod` to publish to production.'
    );
  }
  if (!argv.project) {
    throw new PublishFailure(
      'PROJECT_REQUIRED',
      'Name the project to publish to with `--project <slug>`.'
    );
  }

  const input = resolveInput(argv.path ?? '.', config);
  if (await isProjectClone(input.folder)) {
    throw new PublishFailure(
      'GIT_CHECKOUT',
      'This folder is a clone of a Redocly project. Use `git push` and `redocly project pr create` instead.'
    );
  }

  const platformUrl = getPlatformUrl(config);
  const credentials = await getPlatformCredentials(platformUrl, version);
  if (!credentials) {
    throw loginRequired(platformUrl);
  }
  const options = { platformUrl, version, anonymousId: getAnonymousId(), ...credentials };

  try {
    const project = await findProjectBySlug({ ...options, slug: argv.project });
    fields.project = {
      id: project.project,
      slug: project.projectSlug,
      organizationId: project.organization,
      organizationSlug: project.organizationSlug,
      residency: platformUrl,
      linkedBy: 'flag',
    };

    let snapshot: { files: PublishFile[]; hasExternalRefs: boolean };
    if (input.api) {
      snapshot = await bundleApi(input.api, config);
      fields.skipped = { count: 0, files: [] };
    } else {
      snapshot = { files: await readFolder(input.folder, fields), hasExternalRefs: false };
    }
    const { files, hasExternalRefs } = snapshot;
    const toFields = (result: PublishResponse) =>
      input.api
        ? mapBuildErrors(publishFields(result), input.api, hasExternalRefs)
        : publishFields(result);

    logger.info(`Publishing ${files.length} files to ${project.projectSlug}.\n`);
    let result = await createPublish({ ...options, ...project, files });
    Object.assign(fields, toFields(result));

    if (argv.wait) {
      logger.info(`Waiting for the build of commit ${result.commitSha}.\n`);
      result = await waitForPublish({ ...options, ...project, publish: result });
      Object.assign(fields, toFields(result));
      checkOutcome(result);
    }
  } catch (error) {
    if (error instanceof PublishFailure) throw error;
    const failure = apiFailure(error, credentials, platformUrl);
    const { repositoryUrl } = failure.details;
    if (repositoryUrl && fields.project) {
      fields.project = { ...fields.project, gitConnected: true, repositoryUrl };
    }
    throw failure;
  }
}

// The files of the snapshot of a docs folder. Adds the files that the upload filter left out to `fields`.
async function readFolder(folder: string, fields: PublishFields): Promise<PublishFile[]> {
  const isInRepository = isInGitRepository(folder);
  const { files, skipped } = await collectFiles(folder, isInRepository);
  fields.skipped = { count: skipped.length, files: skipped.slice(0, MAX_LISTED_FILES) };
  if (skipped.length > 0) {
    logger.info(`Skipped ${skipped.length} files: ${skipped.slice(0, 10).join(', ')}\n`);
  }
  if (files.length === 0) {
    const rules = isInRepository ? 'the ignore rules of Git' : 'its .gitignore files';
    throw new PublishFailure(
      'NOTHING_TO_PUBLISH',
      `The folder has no file to publish: ${rules} and the files that are never published exclude all of them.`
    );
  }

  return files.map((file) => ({ path: file, content: readFileSync(path.join(folder, file)) }));
}

// The snapshot of a single API description: the bundle that `redocly bundle` makes, as `index.yaml`.
async function bundleApi(api: Entrypoint, config: Config) {
  const result = await bundle({ ref: api.path, config: config.forAlias(api.alias) }).catch(
    (error: Error) => {
      throw new PublishFailure(
        'BUNDLE_FAILED',
        `${formatPath(api.path)} does not bundle: ${error.message}`
      );
    }
  );
  const errors = result.problems.filter((problem) => problem.severity === 'error');
  if (errors.length > 0) {
    throw new PublishFailure(
      'BUNDLE_FAILED',
      `${formatPath(api.path)} does not bundle: ${errors.map((problem) => problem.message).join(' ')}`
    );
  }
  // Every file that the bundler read, the root file included.
  const hasExternalRefs = result.fileDependencies.size > 1;
  // `sortTopLevelKeys` takes every kind of API description; the cast only satisfies its parameter type.
  const content = dumpBundle(sortTopLevelKeys(result.bundle.parsed as Oas3Definition), 'yaml');

  return { files: [{ path: BUNDLED_API_FILE, content: Buffer.from(content) }], hasExternalRefs };
}

// The files to upload and the skipped files and folders, relative to `folder` with `/` separators.
// In a Git repository, Git decides which files its ignore rules exclude. Outside one, the
// `.gitignore` files in `folder` and below apply as Git would apply them.
async function collectFiles(folder: string, isInRepository: boolean) {
  const notIgnored = isInRepository ? await listNotIgnoredFiles(folder) : undefined;
  const files: string[] = [];
  const skipped: string[] = [];

  const visit = (relativeFolder: string, gitignores: Gitignore[]) => {
    const absoluteFolder = path.join(folder, relativeFolder);
    const applied = notIgnored
      ? gitignores
      : [...gitignores, ...readGitignore(absoluteFolder, relativeFolder)];

    for (const entry of readdirSync(absoluteFolder, { withFileTypes: true })) {
      const relativePath = path.posix.join(relativeFolder, entry.name);
      const isExcluded =
        DENIED_NAME.test(entry.name) ||
        (notIgnored
          ? entry.isFile() && !notIgnored.has(relativePath)
          : isIgnored(applied, relativePath, entry.isDirectory()));

      if (entry.isDirectory() && !isExcluded) {
        visit(relativePath, applied);
      } else if (entry.isFile() && !isExcluded) {
        files.push(relativePath);
      } else {
        skipped.push(entry.isDirectory() ? `${relativePath}/` : relativePath);
      }
    }
  };
  visit('', []);

  return { files, skipped };
}

type Gitignore = { base: string; rules: Ignore };

function readGitignore(absoluteFolder: string, relativeFolder: string): Gitignore[] {
  const file = path.join(absoluteFolder, '.gitignore');
  if (!existsSync(file)) {
    return [];
  }

  return [{ base: relativeFolder, rules: ignore().add(readFileSync(file, 'utf8')) }];
}

// The deepest `.gitignore` with a matching pattern decides, as in Git.
function isIgnored(gitignores: Gitignore[], relativePath: string, isDirectory: boolean): boolean {
  for (const { base, rules } of gitignores.toReversed()) {
    const { ignored, unignored } = rules.test(
      path.posix.relative(base, relativePath) + (isDirectory ? '/' : '')
    );
    if (ignored || unignored) {
      return ignored;
    }
  }

  return false;
}

async function listNotIgnoredFiles(folder: string): Promise<Set<string>> {
  const { output } = await runGit(
    ['-C', folder, 'ls-files', '-z', '--cached', '--others', '--exclude-standard'],
    { capture: true }
  );

  return new Set(output.split('\0').filter(Boolean));
}

function publishFields(publish: PublishResponse) {
  return {
    publishId: publish.id,
    target: publish.target,
    publishState: PUBLISH_STATES[publish.status],
    siteUrl: publish.siteUrl,
    commitSha: publish.commitSha,
    hasChanges: publish.hasChanges,
    buildUrl: publish.buildUrl ?? undefined,
    buildErrors: publish.buildErrors,
    buildErrorCount: publish.buildErrorCount,
  };
}

// The build reports `index.yaml`, the bundle. A line of the bundle is not a line of the input when the
// bundle has the content of other files.
function mapBuildErrors(
  resultFields: ReturnType<typeof publishFields>,
  api: Entrypoint,
  hasExternalRefs: boolean
) {
  return {
    ...resultFields,
    buildErrors: resultFields.buildErrors?.map((buildError) =>
      buildError.file === BUNDLED_API_FILE
        ? {
            ...buildError,
            file: formatPath(api.path),
            line: hasExternalRefs ? null : buildError.line,
          }
        : buildError
    ),
  };
}

function checkOutcome(publish: PublishResponse) {
  if (publish.status === 'building') {
    throw new PublishFailure(
      'WAIT_TIMEOUT',
      `The build of commit ${publish.commitSha} did not finish in 10 minutes. Run \`redocly project status\` and compare the commitSha.`
    );
  }
  if (publish.status === 'superseded') {
    throw new PublishFailure(
      'PUBLISH_SUPERSEDED',
      'A newer commit replaced this one before it went live. Run `redocly project status`.'
    );
  }
  if (publish.status === 'failed') {
    throw new PublishFailure(
      (publish.failure && FAILURE_CODES[publish.failure.reason]) ?? 'BUILD_FAILED',
      publish.failure?.message ?? 'The publish failed.'
    );
  }
}

function printOutput(output: PublishOutput, json: boolean | undefined) {
  if (json) {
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

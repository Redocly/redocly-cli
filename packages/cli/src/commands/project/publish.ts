import { isPlainObject, logger, parseYaml, type Config } from '@redocly/openapi-core';
import {
  createPublish,
  findProjectBySlug,
  getPlatformCredentials,
  getPlatformUrl,
  parseProjectGitUrl,
  PlatformApiError,
  PlatformConnectionError,
  waitForPublish,
  type PlatformCredentials,
  type PublishResponse,
} from '@redocly/platform-integration';
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import * as path from 'node:path';

import { getAnonymousId, isTelemetryEnabled } from '../../utils/telemetry.js';
import { CommandExitError, type CommandArgs } from '../../wrapper.js';
import { runGit } from './utils.js';

export type ProjectPublishArgv = {
  path?: string;
  prod?: boolean;
  project?: string;
  wait?: boolean;
  json?: boolean;
};

const CODE_MANIFESTS = ['package.json', 'go.mod', 'pom.xml', 'Cargo.toml', 'pyproject.toml'];
const API_DESCRIPTION_KEYS = ['openapi', 'swagger', 'asyncapi', 'arazzo'];
// Never uploaded, whatever the `.gitignore` files say. A matching folder is skipped as a whole.
const DENIED_NAME = /^(\.git|node_modules|\.redocly|\.env|\.env\..*|.*\.pem|.*\.key|\.DS_Store)$/;
const MAX_LISTED_FILES = 100;

const PUBLISH_STATES: Record<string, string> = {
  building: 'building',
  succeeded: 'published',
  failed: 'failed',
};

const FAILURE_CODES: Record<string, string> = {
  build: 'BUILD_FAILED',
  checks: 'CHECKS_FAILED',
  deployment: 'DEPLOY_FAILED',
};

// The code for an API error without a problem code.
const STATUS_CODES: Record<number, string> = {
  400: 'INVALID_ARGUMENTS',
  403: 'NOT_ALLOWED',
  404: 'PROJECT_NOT_FOUND',
  413: 'UPLOAD_TOO_LARGE',
  429: 'RATE_LIMITED',
  503: 'SERVICE_UNAVAILABLE',
};

const LOGIN_REQUIRED_ACTION = {
  type: 'confirm',
  message: 'Ask the person to run `redocly login` in a terminal, then run this command again.',
};

// The result fields of the CLI contract that are known when the command ends.
type PublishFields = Partial<ReturnType<typeof publishFields>> & {
  skipped?: { count: number; files: string[] };
  project?: {
    id: string;
    slug: string;
    organizationId: string;
    organizationSlug: string;
    residency: string;
    linkedBy: 'flag';
    gitConnected?: boolean;
    repositoryUrl?: string;
  };
};

type PublishOutput = PublishFields & {
  ok: boolean;
  error?: { code: string; message: string; retryAfterSeconds?: number };
  humanAction?: typeof LOGIN_REQUIRED_ACTION;
};

class PublishFailure extends Error {
  constructor(
    public code: string,
    message: string,
    public details: Pick<PublishOutput, 'humanAction'> & { retryAfterSeconds?: number } = {}
  ) {
    super(message);
  }
}

// Uploads a docs folder as a full snapshot to production, and with `--wait` follows the build.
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
    const { humanAction, retryAfterSeconds } = error.details;
    output = {
      ok: false,
      error: { code: error.code, message: error.message, retryAfterSeconds },
      humanAction,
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

  const folder = resolveFolder(argv.path ?? '.');
  checkDocsFolder(folder, argv.path ?? '.');

  const isInRepository = isInGitRepository(folder);
  if (isInRepository) {
    const origin = await runGit(['-C', folder, 'remote', 'get-url', 'origin'], { capture: true });
    if (origin.code === 0 && parseProjectGitUrl(origin.output)) {
      throw new PublishFailure(
        'GIT_CHECKOUT',
        'This folder is a clone of a Redocly project. Use `git push` and `redocly project pr create` instead.'
      );
    }
  }

  const { files, skipped } = await collectFiles(folder, isInRepository);
  fields.skipped = { count: skipped.length, files: skipped.slice(0, MAX_LISTED_FILES) };
  if (skipped.length > 0) {
    logger.info(`Skipped ${skipped.length} files: ${skipped.slice(0, 10).join(', ')}\n`);
  }
  if (files.length === 0) {
    throw new PublishFailure(
      'NOTHING_TO_PUBLISH',
      'The folder has no file to publish: `.gitignore` or the files that are never published exclude all of them.'
    );
  }

  const platformUrl = getPlatformUrl(config);
  const credentials = await getPlatformCredentials(platformUrl, version);
  if (!credentials) {
    throw loginRequired();
  }
  const options = {
    platformUrl,
    version,
    anonymousId: isTelemetryEnabled(config) ? getAnonymousId() : undefined,
    ...credentials,
  };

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

    logger.info(`Publishing ${files.length} files to ${project.projectSlug}.\n`);
    let result = await createPublish({
      ...options,
      ...project,
      files: files.map((file) => ({ path: file, content: readFileSync(path.join(folder, file)) })),
    });
    Object.assign(fields, publishFields(result));

    if (argv.wait) {
      logger.info(`Waiting for the build of commit ${result.commitSha}.\n`);
      result = await waitForPublish({ ...options, ...project, publish: result });
      Object.assign(fields, publishFields(result));
      checkOutcome(result);
    }
  } catch (error) {
    if (error instanceof PlatformApiError) {
      throw apiFailure(error, credentials, fields);
    }
    if (error instanceof PlatformConnectionError) {
      throw new PublishFailure('SERVICE_UNAVAILABLE', error.message);
    }
    throw error;
  }
}

function resolveFolder(inputPath: string): string {
  const folder = path.resolve(inputPath);
  if (!existsSync(folder)) {
    throw new PublishFailure('INVALID_ARGUMENTS', `${inputPath} does not exist.`);
  }
  if (!statSync(folder).isDirectory()) {
    throw new PublishFailure('INVALID_ARGUMENTS', `${inputPath} is not a folder.`);
  }

  return realpathSync(folder);
}

function checkDocsFolder(folder: string, inputPath: string) {
  if (folder === realpathSync(homedir()) || folder === path.parse(folder).root) {
    throw new PublishFailure(
      'NOT_A_DOCS_FOLDER',
      `${inputPath} is your home folder or the root of the file system, which is never published. Give the path of a docs folder.`
    );
  }

  const reason = whyNotDocsFolder(folder);
  if (reason) {
    const found = findDocs(folder);
    const suggestion = found
      ? ` Did you mean \`${path.relative(process.cwd(), path.join(folder, found))}\`?`
      : '';
    throw new PublishFailure(
      'NOT_A_DOCS_FOLDER',
      `${inputPath} is not a docs folder: ${reason}.${suggestion}`
    );
  }
}

// Why `folder` is not a docs folder; undefined when it is one.
function whyNotDocsFolder(folder: string): string | undefined {
  const names = readdirSync(folder);
  if (names.includes('redocly.yaml')) {
    return undefined;
  }

  const manifest = names.find((name) => CODE_MANIFESTS.includes(name));
  if (manifest) {
    return `it has ${manifest} and no redocly.yaml`;
  }

  if (names.some((name) => name.endsWith('.md') || isApiDescription(path.join(folder, name)))) {
    return undefined;
  }

  return 'it has no redocly.yaml, Markdown file or API description';
}

// A docs subfolder or an API description in `folder`.
function findDocs(folder: string): string | undefined {
  const entries = readdirSync(folder, { withFileTypes: true }).filter(
    (entry) => !DENIED_NAME.test(entry.name)
  );

  return (
    entries.find(
      (entry) => entry.isDirectory() && !whyNotDocsFolder(path.join(folder, entry.name))
    ) ?? entries.find((entry) => entry.isFile() && isApiDescription(path.join(folder, entry.name)))
  )?.name;
}

function isApiDescription(file: string): boolean {
  if (!/\.(ya?ml|json)$/.test(file) || !statSync(file).isFile()) {
    return false;
  }

  try {
    const document = parseYaml(readFileSync(file, 'utf8'));
    return isPlainObject(document) && API_DESCRIPTION_KEYS.some((key) => key in document);
  } catch {
    return false;
  }
}

function isInGitRepository(folder: string): boolean {
  for (let current = folder; ; current = path.dirname(current)) {
    if (existsSync(path.join(current, '.git'))) {
      return true;
    }
    if (current === path.dirname(current)) {
      return false;
    }
  }
}

// The files to upload and the skipped files and folders, relative to `folder` with `/` separators.
// In a Git repository, Git decides which files its ignore rules exclude.
async function collectFiles(folder: string, isInRepository: boolean) {
  const notIgnored = isInRepository ? await listNotIgnoredFiles(folder) : undefined;
  const files: string[] = [];
  const skipped: string[] = [];

  const visit = (relativeFolder: string) => {
    for (const entry of readdirSync(path.join(folder, relativeFolder), { withFileTypes: true })) {
      const relativePath = path.posix.join(relativeFolder, entry.name);
      const isDenied = DENIED_NAME.test(entry.name);

      if (entry.isDirectory() && !isDenied) {
        visit(relativePath);
      } else if (entry.isFile() && !isDenied && (notIgnored?.has(relativePath) ?? true)) {
        files.push(relativePath);
      } else {
        skipped.push(entry.isDirectory() ? `${relativePath}/` : relativePath);
      }
    }
  };
  visit('');

  return { files, skipped };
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
      FAILURE_CODES[publish.failure?.reason ?? ''] ?? 'BUILD_FAILED',
      publish.failure?.message ?? 'The publish failed.'
    );
  }
}

function apiFailure(
  error: PlatformApiError,
  credentials: PlatformCredentials,
  fields: PublishFields
): PublishFailure {
  if (error.status === 401) {
    return 'apiKey' in credentials
      ? new PublishFailure('INVALID_API_KEY', 'The API key in REDOCLY_AUTHORIZATION was refused.')
      : loginRequired();
  }

  const { code, repositoryUrl, retryAfterSeconds } = error.details;
  if (repositoryUrl && fields.project) {
    fields.project = { ...fields.project, gitConnected: true, repositoryUrl };
  }

  return new PublishFailure(code ?? STATUS_CODES[error.status] ?? 'SERVER_ERROR', error.message, {
    retryAfterSeconds,
  });
}

function loginRequired() {
  return new PublishFailure(
    'LOGIN_REQUIRED',
    'Publishing to production needs a login. Run `redocly login`, then run this command again.',
    { humanAction: LOGIN_REQUIRED_ACTION }
  );
}

function printOutput(output: PublishOutput, json: boolean | undefined) {
  if (json) {
    logger.output(`${JSON.stringify(output)}\n`);
    return;
  }

  if (output.error) {
    logger.error(`${output.error.message}\n`);
    for (const buildError of output.buildErrors ?? []) {
      const location = [buildError.file, buildError.line].filter(Boolean).join(':');
      logger.error(`  ${location ? `${location} ` : ''}${buildError.message}\n`);
    }
    return;
  }

  logger.output(
    output.publishState === 'published'
      ? `Published to ${output.siteUrl}\n`
      : `Publish started. The site at ${output.siteUrl} updates when the build ends.\n`
  );
}

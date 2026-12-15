import { logger, type Config } from '@redocly/openapi-core';
import {
  findProjectBySlug,
  getPlatformCredentials,
  getPlatformUrl,
  getProjectStatus,
  PlatformApiError,
  PlatformConnectionError,
  type BuildErrorResponse,
} from '@redocly/platform-integration';

import { CommandExitError, type CommandArgs } from '../../wrapper.js';
import {
  apiFailure,
  isProjectClone,
  PublishFailure,
  resolveInput,
  type ProjectField,
  type PublishInput,
} from './publish.js';

export type ProjectStatusArgv = {
  path?: string;
  project?: string;
  json?: boolean;
};

// The result fields of the CLI contract that are known when the command ends.
type StatusFields = {
  login?: {
    loggedIn: boolean;
    method?: 'session' | 'api-key';
    residency?: string;
    organizationId?: string;
    organizationSlug?: string;
  };
  mode?: 'folder' | 'git';
  input?: { path: string; kind: PublishInput['kind'] };
  project?: ProjectField | null;
  canPublishProd?: boolean;
  publishState?: string;
  siteUrl?: string;
  commitSha?: string;
  buildUrl?: string;
  buildErrors?: BuildErrorResponse[];
  buildErrorCount?: number;
};

type StatusOutput = StatusFields & {
  ok: boolean;
  error?: { code: string; message: string; retryAfterSeconds?: number };
};

// Reports the login, the project and the state of production. It never asks a person for anything,
// so the exit code is 0 for `ok: true` and 1 otherwise, never 2.
export async function handleProjectStatus({
  argv,
  config,
  version,
}: CommandArgs<ProjectStatusArgv>) {
  const fields: StatusFields = {};
  let output: StatusOutput;

  try {
    await readStatus(argv, config, version, fields);
    output = { ok: true, ...fields };
  } catch (error) {
    if (!(error instanceof PublishFailure)) throw error;
    const { retryAfterSeconds } = error.details;
    output = { ok: false, error: { code: error.code, message: error.message, retryAfterSeconds } };
  }

  printOutput(output, argv.json);

  if (!output.ok) {
    throw new CommandExitError(1);
  }
}

async function readStatus(
  argv: ProjectStatusArgv,
  config: Config,
  version: string,
  fields: StatusFields
) {
  const inputPath = argv.path ?? '.';
  const input = resolveInput(inputPath, config);
  const platformUrl = getPlatformUrl(config);
  const credentials = await getPlatformCredentials(platformUrl, version);

  fields.login = credentials
    ? {
        loggedIn: true,
        method: 'apiKey' in credentials ? 'api-key' : 'session',
        residency: platformUrl,
      }
    : { loggedIn: false };
  fields.mode = (await isProjectClone(input.folder)) ? 'git' : 'folder';
  fields.input = { path: inputPath, kind: input.kind };
  fields.project = null;
  fields.canPublishProd = false;

  if (fields.mode === 'git' || !argv.project) {
    fields.publishState = 'unpublished';
    return;
  }
  // The state cannot be read without a login.
  if (!credentials) {
    return;
  }

  const options = { platformUrl, version, ...credentials };
  try {
    const project = await findProjectBySlug({ ...options, slug: argv.project });
    const status = await getProjectStatus({ ...options, ...project });

    fields.login = {
      ...fields.login,
      organizationId: status.organizationId,
      organizationSlug: status.organizationSlug,
    };
    fields.project = {
      id: status.projectId,
      slug: status.projectSlug,
      organizationId: status.organizationId,
      organizationSlug: status.organizationSlug,
      residency: platformUrl,
      linkedBy: 'flag',
      gitConnected: status.gitConnected,
      repositoryUrl: status.repositoryUrl,
    };
    fields.canPublishProd = status.canPublishProd;
    fields.publishState = status.publishState;
    fields.siteUrl = status.siteUrl;
    fields.commitSha = status.commitSha;
    fields.buildUrl = status.buildUrl;
    fields.buildErrors = status.buildErrors;
    fields.buildErrorCount = status.buildErrorCount;
  } catch (error) {
    // An expired session is a state, not an error.
    if (error instanceof PlatformApiError && error.status === 401 && !('apiKey' in credentials)) {
      fields.login = { loggedIn: false };
      return;
    }
    if (error instanceof PlatformApiError) {
      throw apiFailure(error, credentials, fields);
    }
    if (error instanceof PlatformConnectionError) {
      throw new PublishFailure('SERVICE_UNAVAILABLE', error.message);
    }
    throw error;
  }
}

function printOutput(output: StatusOutput, json: boolean | undefined) {
  if (json) {
    logger.output(`${JSON.stringify(output)}\n`);
    return;
  }

  if (output.error) {
    logger.error(`${output.error.message}\n`);
    return;
  }

  const { login, project, publishState, siteUrl } = output;
  logger.output(`Logged in: ${login?.loggedIn ? `yes, with ${login.method}` : 'no'}\n`);
  logger.output(`Project: ${project?.slug ?? 'none'}\n`);
  logger.output(`State: ${publishState ?? 'unknown. Run `redocly login` to read it.'}\n`);
  if (siteUrl) {
    logger.output(`Site: ${siteUrl}\n`);
  }
  for (const buildError of output.buildErrors ?? []) {
    const location = [buildError.file, buildError.line].filter(Boolean).join(':');
    logger.output(`  ${location ? `${location} ` : ''}${buildError.message}\n`);
  }
}

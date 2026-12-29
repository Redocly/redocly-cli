import { logger } from '@redocly/openapi-core';
import {
  createTemporaryProject,
  getProjectStatus,
  PlatformApiError,
  PlatformConnectionError,
  saveTemporaryProject,
  type ProjectStatusResponse,
  type TemporaryProject,
} from '@redocly/platform-integration';
import * as path from 'node:path';

import { apiFailure, failure, type Failure, type PublishInput } from './publish-common.js';
import { notLoggedInMessage } from './utils.js';

type Lease =
  | { state: 'live'; status: ProjectStatusResponse }
  | { state: 'claimed'; organizationId: string; projectId: string }
  | { state: 'expired' };

type RequestOptions = { platformUrl: string; version: string };

const MAX_NAME_LENGTH = 40;

const STYLING_EXTENSIONS = [
  '.css',
  ...['.apng', '.avif', '.bmp', '.gif', '.ico', '.jpeg', '.jpg', '.png', '.svg'],
  ...['.tif', '.tiff', '.webp'],
  ...['.woff2', '.woff', '.ttf', '.otf', '.eot'],
];

const CONTENT_EXTENSIONS = [
  ...STYLING_EXTENSIONS,
  ...['.md', '.txt', '.pdf', '.csv'],
  ...['.yaml', '.yml', '.json', '.graphql', '.gql', '.proto'],
  ...['.mermaid', '.puml', '.excalidraw'],
  ...['.mp4', '.webm', '.mov'],
];

const TOOL_FILES = [
  'package.json',
  'package-lock.json',
  'npm-shrinkwrap.json',
  'pnpm-lock.yaml',
  'pnpm-workspace.yaml',
  'tsconfig.json',
  'jsconfig.json',
];

// The path that a temporary project is stored by.
export function storagePathOf(input: PublishInput): string {
  return input.api ? input.api.path : input.folder;
}

// Creates a temporary project and stores it as the one of the input. When it cannot be stored, a
// warning says that the next publish creates another one.
export async function createProjectOf(
  input: PublishInput,
  { platformUrl, version }: RequestOptions
): Promise<TemporaryProject | Failure> {
  let project: TemporaryProject;
  try {
    const { organizationId, projectId, apiKey, claimUrl, expiresAt } = await createTemporaryProject(
      {
        platformUrl,
        version,
        name: nameOf(input),
      }
    );
    project = { organizationId, projectId, apiKey, claimUrl, expiresAt };
  } catch (error) {
    if (!(error instanceof PlatformApiError || error instanceof PlatformConnectionError)) {
      throw error;
    }
    // A residency with no temporary projects.
    if (error instanceof PlatformApiError && error.status === 404) {
      return loginWithProdRequired(platformUrl);
    }
    return toAnonymousOutput(apiFailure(error, {}, platformUrl), platformUrl);
  }

  try {
    saveTemporaryProject(project, storagePathOf(input), platformUrl);
  } catch (error) {
    logger.warn(
      `The temporary project was not saved: ${error instanceof Error ? error.message : String(error)}. The next publish creates another one.\n`
    );
  }
  return project;
}

export async function readLease(
  project: TemporaryProject,
  { platformUrl, version, command }: RequestOptions & { command: string }
): Promise<Lease | Failure> {
  try {
    const status = await getProjectStatus({
      platformUrl,
      version,
      command,
      apiKey: project.apiKey,
      organization: project.organizationId,
      project: project.projectId,
    });
    return { state: 'live', status };
  } catch (error) {
    if (!(error instanceof PlatformApiError || error instanceof PlatformConnectionError)) {
      throw error;
    }
    if (error instanceof PlatformApiError && error.details.code === 'PROJECT_CLAIMED') {
      const { organizationId, projectId } = error.details;
      if (organizationId && projectId) {
        return { state: 'claimed', organizationId, projectId };
      }
    }
    const output = apiFailure(error, project, platformUrl);
    return isExpired(output) ? { state: 'expired' } : output;
  }
}

// For the output of a request with the key of a temporary project. The platform forgets an expired
// project after some time, and then it refuses the key.
export function isExpired({ error }: Failure): boolean {
  return error.code === 'PROJECT_EXPIRED' || error.code === 'INVALID_API_KEY';
}

// The output of a publish with no account, which asks for a login when only a login can fix the cause.
export function toAnonymousOutput<Output extends Failure>(
  output: Output,
  platformUrl: string
): Output {
  const { error, humanAction } = loginWithProdRequired(platformUrl);
  switch (output.error.code) {
    case 'ANONYMOUS_BUDGET_EXCEEDED':
      return {
        ...output,
        error: {
          code: error.code,
          message: `Publishing with no account is not available now. ${error.message}`,
        },
        humanAction,
      };
    case 'ANONYMOUS_CREATE_LIMIT':
      return {
        ...output,
        error: {
          code: error.code,
          message: `This network created too many temporary projects. ${error.message}`,
          retryAfterSeconds: output.error.retryAfterSeconds,
        },
        humanAction,
      };
    case 'PROJECT_CLAIMED':
      return {
        ...output,
        error: {
          code: 'PROJECT_CLAIMED',
          message: `Someone claimed the temporary project of this input. ${error.message}`,
        },
        humanAction,
      };
    case 'PROJECT_EXPIRED':
    case 'INVALID_API_KEY':
      return {
        ...output,
        error: {
          code: 'SERVER_ERROR',
          message: 'The key of the new temporary project was refused. Run this command again.',
        },
      };
    default:
      return output;
  }
}

// A run with no account never has `--prod`, and a run with a login needs it.
function loginWithProdRequired(platformUrl: string): Failure {
  return failure(
    'LOGIN_REQUIRED',
    `${notLoggedInMessage(platformUrl)} Then run this command again with \`--prod\`.`,
    {
      type: 'confirm',
      message:
        'Ask the person to run `redocly login` in a terminal, then run this command again with `--prod`.',
    }
  );
}

export function isContent(filePath: string, isFolder: boolean): boolean {
  const { dir, base, ext } = path.posix.parse(filePath.toLowerCase());
  if (base.startsWith('.')) {
    return false;
  }
  if (isFolder) {
    return true;
  }
  const extensions = dir.split('/').includes('@theme') ? STYLING_EXTENSIONS : CONTENT_EXTENSIONS;
  return !TOOL_FILES.includes(base) && extensions.includes(ext);
}

export function configNotUploaded(skippedFiles: string[]): Failure | undefined {
  const configFile = skippedFiles.find((file) =>
    ['redocly.yaml', 'redocly.yml'].includes(path.basename(file).toLowerCase())
  );
  if (!configFile) {
    return undefined;
  }
  return failure(
    'CONFIG_NOT_UPLOADED',
    `${configFile} is a symbolic link or is ignored by Git, so it is not uploaded, and the site would not have its settings, such as the access rules. Make it a regular file that Git does not ignore, then run this command again.`
  );
}

function nameOf(input: PublishInput): string {
  const name = input.api ? path.parse(input.api.path).name : path.basename(input.folder);
  return name.slice(0, MAX_NAME_LENGTH);
}

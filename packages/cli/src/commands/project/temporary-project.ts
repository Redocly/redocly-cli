import { isAbsoluteUrl, isPlainObject, logger } from '@redocly/openapi-core';
import {
  createTemporaryProject,
  getProjectStatus,
  PlatformApiError,
  PlatformConnectionError,
  type ProjectStatusResponse,
  type TemporaryProjectResponse,
} from '@redocly/platform-integration';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import * as path from 'node:path';

import { REDOCLY_HOME_FOLDER } from '../../utils/constants.js';
import { apiFailure, loginRequired, type Failure, type PublishInput } from './publish-common.js';

export type TemporaryProject = Pick<
  TemporaryProjectResponse,
  'organizationId' | 'projectId' | 'apiKey' | 'claimUrl' | 'expiresAt'
>;

type Lease =
  | { state: 'live'; status: ProjectStatusResponse }
  | { state: 'claimed'; organizationId: string; projectId: string }
  | { state: 'expired' };

type RequestOptions = { platformUrl: string; version: string };

const MAX_NAME_LENGTH = 40;

// The temporary project of the last anonymous publish of the input, also an expired or claimed one.
export function readTemporaryProject(
  input: PublishInput,
  platformUrl: string
): TemporaryProject | undefined {
  const file = storeFileOf(input, platformUrl);
  if (!existsSync(file)) {
    return undefined;
  }
  try {
    const project: unknown = JSON.parse(readFileSync(file, 'utf8'));
    return isTemporaryProject(project) ? project : undefined;
  } catch {
    return undefined;
  }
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
      return loginRequired(platformUrl);
    }
    return toAnonymousOutput(apiFailure(error, {}, platformUrl), platformUrl);
  }

  const file = storeFileOf(input, platformUrl);
  try {
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, `${JSON.stringify(project, null, 2)}\n`, { mode: 0o600 });
  } catch (error) {
    logger.warn(
      `The temporary project was not saved in ${path.dirname(file)}: ${error instanceof Error ? error.message : String(error)}. The next publish creates another one.\n`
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
  const { error, humanAction } = loginRequired(platformUrl);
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

// Outside the published folder, because the file has a secret.
function storeFileOf(input: PublishInput, platformUrl: string): string {
  const inputPath = input.api ? input.api.path : input.folder;
  const canonicalPath =
    isAbsoluteUrl(inputPath) || !existsSync(inputPath) ? inputPath : realpathSync.native(inputPath);
  const key = createHash('sha256').update(`${platformUrl}\n${canonicalPath}`).digest('hex');
  return path.join(homedir(), REDOCLY_HOME_FOLDER, 'temporary-projects', `${key}.json`);
}

function nameOf(input: PublishInput): string {
  const name = input.api ? path.parse(input.api.path).name : path.basename(input.folder);
  return name.slice(0, MAX_NAME_LENGTH);
}

function isTemporaryProject(value: unknown): value is TemporaryProject {
  return (
    isPlainObject(value) &&
    [value.organizationId, value.projectId, value.apiKey, value.claimUrl, value.expiresAt].every(
      (field) => typeof field === 'string'
    )
  );
}

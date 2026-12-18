import { isAbsoluteUrl, type Config } from '@redocly/openapi-core';
import {
  parseProjectGitUrl,
  PlatformApiError,
  RedoclyOAuthClient,
  type BuildErrorResponse,
  type PlatformConnectionError,
  type PlatformCredentials,
  type ProjectStatusResponse,
} from '@redocly/platform-integration';
import { existsSync, realpathSync, statSync } from 'node:fs';
import * as path from 'node:path';

import type { Entrypoint } from '../../types.js';
import { getAliasOrPath } from '../../utils/miscellaneous.js';
import { notLoggedInMessage, runGit } from './utils.js';

export type ErrorCode =
  | 'PREVIEW_NOT_AVAILABLE'
  | 'PROJECT_REQUIRED'
  | 'INVALID_ARGUMENTS'
  | 'NOT_A_DOCS_FOLDER'
  | 'NOTHING_TO_PUBLISH'
  | 'GIT_CHECKOUT'
  | 'GIT_FAILED'
  | 'BUNDLE_FAILED'
  | 'LOGIN_REQUIRED'
  | 'INVALID_API_KEY'
  | 'NOT_ALLOWED'
  | 'PROJECT_NOT_FOUND'
  | 'GIT_CONNECTED'
  | 'HEAD_MOVED'
  | 'UPLOAD_TOO_LARGE'
  | 'RATE_LIMITED'
  | 'SERVICE_UNAVAILABLE'
  | 'SERVER_ERROR'
  | 'BUILD_FAILED'
  | 'CHECKS_FAILED'
  | 'DEPLOY_FAILED'
  | 'PUBLISH_SUPERSEDED'
  | 'WAIT_TIMEOUT';

type OutputErrorCode = ErrorCode | (string & {});

export type OutputError = { code: OutputErrorCode; message: string; retryAfterSeconds?: number };

type HumanAction = { type: 'confirm'; message: string };

// The output of a command that failed. `humanAction` is set when only a person can fix the cause.
export type Failure = { ok: false; error: OutputError; humanAction?: HumanAction };

export type ProjectField = {
  id: string;
  slug: string;
  organizationId: string;
  organizationSlug: string;
  residency: string;
  linkedBy: 'flag';
  gitConnected: boolean;
  repositoryUrl?: string;
};

export type PublishInput =
  | { kind: 'folder'; folder: string; api?: undefined }
  // No `folder` for an alias with a URL root.
  | { kind: 'file' | 'alias'; folder?: string; api: Entrypoint };

const CODES_BY_STATUS: Partial<Record<number, ErrorCode>> = {
  400: 'INVALID_ARGUMENTS',
  403: 'NOT_ALLOWED',
  404: 'PROJECT_NOT_FOUND',
  413: 'UPLOAD_TOO_LARGE',
  429: 'RATE_LIMITED',
  503: 'SERVICE_UNAVAILABLE',
};

export function failure(code: ErrorCode, message: string, humanAction?: HumanAction): Failure {
  return { ok: false, error: { code, message }, humanAction };
}

// Undefined when the path does not exist.
export function resolveInput(inputPath: string, config: Config): PublishInput | undefined {
  if (config.resolvedConfig.apis?.[inputPath]) {
    const api = getAliasOrPath(config, inputPath);
    return {
      kind: 'alias',
      folder: isAbsoluteUrl(api.path) ? undefined : path.dirname(api.path),
      api,
    };
  }
  if (!existsSync(inputPath)) {
    return undefined;
  }
  if (statSync(inputPath).isFile()) {
    return {
      kind: 'file',
      folder: path.dirname(realpathSync(inputPath)),
      api: getAliasOrPath(config, inputPath),
    };
  }

  return { kind: 'folder', folder: realpathSync(inputPath) };
}

// `git` for a clone of a Redocly project, otherwise `folder`, also with no folder; `GIT_FAILED` when
// Git is missing or cannot read the folder.
export async function readMode(folder: string | undefined): Promise<'git' | 'folder' | Failure> {
  if (!folder || !findRepositoryRoot(folder)) {
    return 'folder';
  }

  const origin = await runGit(['-C', folder, 'remote', 'get-url', 'origin'], {
    capture: true,
  }).catch(() => undefined);
  // Git exits 2 when the repository has no `origin` remote.
  if (!origin || ![0, 2].includes(origin.code)) {
    return gitFailed(folder);
  }

  return origin.code === 0 && parseProjectGitUrl(origin.output) ? 'git' : 'folder';
}

function gitFailed(folder: string): Failure {
  return failure(
    'GIT_FAILED',
    `Git could not read ${folder}. Run \`git status\` there to see why.`
  );
}

export function findRepositoryRoot(folder: string): string | undefined {
  for (let current = folder; ; current = path.dirname(current)) {
    if (existsSync(path.join(current, '.git'))) {
      return current;
    }
    if (current === path.dirname(current)) {
      return undefined;
    }
  }
}

export function apiFailure(
  error: PlatformApiError | PlatformConnectionError,
  credentials: PlatformCredentials,
  platformUrl: string
): Failure {
  if (!(error instanceof PlatformApiError)) {
    return failure('SERVICE_UNAVAILABLE', error.message);
  }
  if (error.status === 401) {
    return 'apiKey' in credentials
      ? failure('INVALID_API_KEY', 'The API key in REDOCLY_AUTHORIZATION was refused.')
      : loginRequired(platformUrl);
  }

  const { code, retryAfterSeconds } = error.details;
  return {
    ok: false,
    error: {
      code: code ?? CODES_BY_STATUS[error.status] ?? 'SERVER_ERROR',
      message: error.message,
      retryAfterSeconds,
    },
  };
}

// The API key from `REDOCLY_AUTHORIZATION`, otherwise the `redocly login` session; undefined when
// there is no usable session, `SERVICE_UNAVAILABLE` when the platform cannot be reached to check it.
export async function readCredentials(
  platformUrl: string,
  version: string
): Promise<PlatformCredentials | Failure | undefined> {
  const apiKey = process.env.REDOCLY_AUTHORIZATION;
  if (apiKey) {
    return { apiKey };
  }

  const authState = await new RedoclyOAuthClient(version).getAuthState(platformUrl);
  if (authState.status === 'offline') {
    return failure(
      'SERVICE_UNAVAILABLE',
      `${platformUrl} cannot be reached to check your login. Run this command again.`
    );
  }

  return authState.status === 'authorized' ? { accessToken: authState.token } : undefined;
}

export function loginRequired(platformUrl: string): Failure {
  return failure('LOGIN_REQUIRED', notLoggedInMessage(platformUrl), {
    type: 'confirm',
    message: 'Ask the person to run `redocly login` in a terminal, then run this command again.',
  });
}

export function projectField(status: ProjectStatusResponse, platformUrl: string): ProjectField {
  return {
    id: status.projectId,
    slug: status.projectSlug,
    organizationId: status.organizationId,
    organizationSlug: status.organizationSlug,
    residency: platformUrl,
    linkedBy: 'flag',
    gitConnected: status.gitConnected,
    repositoryUrl: status.repositoryUrl,
  };
}

export function formatBuildError(buildError: BuildErrorResponse): string {
  const location = [buildError.file, buildError.line].filter(Boolean).join(':');
  return `  ${location ? `${location} ` : ''}${buildError.message}\n`;
}

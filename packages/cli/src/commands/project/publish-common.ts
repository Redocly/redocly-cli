import { isAbsoluteUrl, type Config } from '@redocly/openapi-core';
import {
  InvalidPlatformUrlError,
  parseProjectGitUrl,
  PlatformApiError,
  PlatformConnectionError,
  type BuildErrorResponse,
  type PlatformCredentials,
  type ProjectStatusResponse,
} from '@redocly/platform-integration';
import { existsSync, realpathSync, statSync } from 'node:fs';
import * as path from 'node:path';

import type { Entrypoint } from '../../types.js';
import { getAliasOrPath } from '../../utils/miscellaneous.js';
import { GITHUB_ACTIONS_LOGIN_HINT, notLoggedInMessage, runGit } from './utils.js';

export type ErrorCode =
  | 'PREVIEW_NOT_AVAILABLE'
  | 'PROJECT_REQUIRED'
  | 'CHOOSE_PROJECT'
  | 'INVALID_LINK'
  | 'WRONG_ORGANIZATION'
  | 'INVALID_ARGUMENTS'
  | 'NOT_A_DOCS_FOLDER'
  | 'NOTHING_TO_PUBLISH'
  | 'CONFIG_NOT_UPLOADED'
  | 'GIT_CHECKOUT'
  | 'GIT_FAILED'
  | 'BUNDLE_FAILED'
  | 'LOGIN_REQUIRED'
  | 'ANONYMOUS_IN_CI'
  | 'CLAIM_REQUIRED'
  | 'PROJECT_CLAIMED'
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

type HumanAction =
  | { type: 'confirm' | 'choose'; message: string }
  | { type: 'open-url'; message: string; url: string };

// `project` is `<organization>/<project>`, as `--project` takes it.
export type ProjectChoice = { project: string; name: string };

// The output of a command that failed. `humanAction` is set when only a person can fix the cause.
export type Failure = {
  ok: false;
  error: OutputError;
  humanAction?: HumanAction;
  organizations?: { slug: string; name: string }[];
  projects?: ProjectChoice[];
};

// How a later run without flags reaches the project of a result. `path` is the link file or the
// redocly.yaml, relative to the current folder. `linkedProject` is `<organization>/<project>` (IDs)
// of the project that the existing link names.
export type ProjectLink =
  | { kind: 'project.json'; path: string; written: boolean }
  | { kind: 'redocly.yaml'; path: string }
  | { kind: 'temporary' }
  | {
      kind: 'none';
      reason:
        | 'not-linked'
        | 'linked-to-another-project'
        | 'file-links-another-input'
        | 'invalid-link'
        | 'wrong-organization';
      path?: string;
      linkedProject?: string;
    };

export type ProjectField = {
  id: string;
  slug: string;
  organizationId: string;
  organizationSlug: string;
  residency: string;
  link: ProjectLink;
  // Absent for a claimed temporary project.
  gitConnected?: boolean;
  repositoryUrl?: string;
};

export type PublishInput =
  | { kind: 'folder'; folder: string; api?: undefined }
  // No `folder` for an alias with a URL root.
  | { kind: 'file' | 'alias'; folder?: string; api: Entrypoint };

const CODES_BY_STATUS: Partial<Record<number, ErrorCode>> = {
  400: 'INVALID_ARGUMENTS',
  401: 'NOT_ALLOWED',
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

// `credentials` is `{}` for a request that needs none.
export function apiFailure(
  error: PlatformApiError | PlatformConnectionError,
  credentials: PlatformCredentials | Record<string, never>,
  platformUrl: string
): Failure {
  if (!(error instanceof PlatformApiError)) {
    return failure('SERVICE_UNAVAILABLE', error.message);
  }
  if (error.status === 401) {
    if (!('apiKey' in credentials)) {
      return loginRequired(platformUrl);
    }
    return failure(
      'INVALID_API_KEY',
      process.env.REDOCLY_AUTHORIZATION
        ? 'The API key in REDOCLY_AUTHORIZATION was refused.'
        : 'The short-lived API key of this GitHub Actions job was refused. Run the job again.'
    );
  }

  return problemFailure(error);
}

function problemFailure(error: PlatformApiError): Failure {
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

// For an error of `getPlatformCredentials`: `SERVICE_UNAVAILABLE` when a request got no response, or
// the problem of a refused GitHub OIDC token; throws other errors.
export function credentialsFailure(error: unknown): Failure {
  if (error instanceof PlatformConnectionError) {
    return failure('SERVICE_UNAVAILABLE', error.message);
  }
  if (error instanceof PlatformApiError) {
    return problemFailure(error);
  }
  throw error;
}

export function residencyFailure(error: unknown): Failure {
  if (error instanceof InvalidPlatformUrlError) {
    return failure(
      'INVALID_ARGUMENTS',
      'The residency is not valid. Set `--residency`, or `residency` in the configuration file that this command uses, to `us`, `eu` or the full `https://` URL of the platform.'
    );
  }
  throw error;
}

export function runOptions({ residency, config }: { residency?: string; config?: string }): string {
  return `${residency ? ` --residency ${residency}` : ''}${config ? ` --config ${config}` : ''}`;
}

export function loginRequired(platformUrl: string): Failure {
  if (process.env.GITHUB_ACTIONS === 'true') {
    return failure(
      'LOGIN_REQUIRED',
      `${notLoggedInMessage(platformUrl)} ${GITHUB_ACTIONS_LOGIN_HINT}`,
      {
        type: 'confirm',
        message:
          'Ask the person to set up one of these ways to sign in for the job, then run the job again.',
      }
    );
  }
  return failure('LOGIN_REQUIRED', notLoggedInMessage(platformUrl), {
    type: 'confirm',
    message: `Ask the person to run \`redocly login --residency ${platformUrl}\` in a terminal, then run this command again.`,
  });
}

export function projectField(
  status: Pick<
    ProjectStatusResponse,
    | 'projectId'
    | 'projectSlug'
    | 'organizationId'
    | 'organizationSlug'
    | 'gitConnected'
    | 'repositoryUrl'
  >,
  platformUrl: string,
  link: ProjectLink
): ProjectField {
  return {
    id: status.projectId,
    slug: status.projectSlug,
    organizationId: status.organizationId,
    organizationSlug: status.organizationSlug,
    residency: platformUrl,
    link,
    gitConnected: status.gitConnected,
    repositoryUrl: status.repositoryUrl,
  };
}

export function formatBuildError(buildError: BuildErrorResponse): string {
  const location = [buildError.file, buildError.line].filter(Boolean).join(':');
  return `  ${location ? `${location} ` : ''}${buildError.message}\n`;
}

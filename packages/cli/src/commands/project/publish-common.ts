import { isPlainObject, parseYaml, type Config } from '@redocly/openapi-core';
import {
  parseProjectGitUrl,
  PlatformApiError,
  PlatformConnectionError,
  type BuildErrorResponse,
  type PlatformCredentials,
} from '@redocly/platform-integration';
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import * as path from 'node:path';

import type { Entrypoint } from '../../types.js';
import { getAliasOrPath } from '../../utils/miscellaneous.js';
import { notLoggedInMessage, runGit } from './utils.js';

// The error codes of the CLI contract that `project publish` and `project status` give.
export type ErrorCode =
  | 'PREVIEW_NOT_AVAILABLE'
  | 'PROJECT_REQUIRED'
  | 'INVALID_ARGUMENTS'
  | 'NOT_A_DOCS_FOLDER'
  | 'NOTHING_TO_PUBLISH'
  | 'GIT_CHECKOUT'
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

// An API problem code that `ErrorCode` does not list passes through unchanged.
type OutputErrorCode = ErrorCode | (string & {});

export type OutputError = { code: OutputErrorCode; message: string; retryAfterSeconds?: number };

export type ProjectField = {
  id: string;
  slug: string;
  organizationId: string;
  organizationSlug: string;
  residency: string;
  linkedBy: 'flag';
  gitConnected?: boolean;
  repositoryUrl?: string;
};

// `[path]` of `project publish` and `project status`.
export type PublishInput = {
  kind: 'folder' | 'file' | 'alias';
  // The docs folder, or the folder of the API description.
  folder: string;
  // Set for a single API description file or an API alias of redocly.yaml.
  api?: Entrypoint;
};

const LOGIN_REQUIRED_ACTION = {
  type: 'confirm',
  message: 'Ask the person to run `redocly login` in a terminal, then run this command again.',
} as const;

export class PublishFailure extends Error {
  constructor(
    public code: OutputErrorCode,
    message: string,
    public details: {
      humanAction?: typeof LOGIN_REQUIRED_ACTION;
      retryAfterSeconds?: number;
      repositoryUrl?: string;
    } = {}
  ) {
    super(message);
  }

  get outputError(): OutputError {
    return {
      code: this.code,
      message: this.message,
      retryAfterSeconds: this.details.retryAfterSeconds,
    };
  }
}

const CODE_MANIFESTS = ['package.json', 'go.mod', 'pom.xml', 'Cargo.toml', 'pyproject.toml'];
const API_DESCRIPTION_KEYS = ['openapi', 'swagger', 'asyncapi', 'arazzo'];

// Never uploaded, whatever the `.gitignore` files say. A matching folder is skipped as a whole.
export const DENIED_NAME =
  /^(\.git|node_modules|\.redocly|\.env|\.env\..*|.*\.pem|.*\.key|\.DS_Store|\.npmrc|\.netrc|\.pypirc|id_rsa.*|id_ed25519.*|.*\.p12|.*\.pfx|credentials\.json|.*\.kdbx)$/;

// The code for an API error without a problem code.
const STATUS_CODES: Partial<Record<number, ErrorCode>> = {
  400: 'INVALID_ARGUMENTS',
  403: 'NOT_ALLOWED',
  404: 'PROJECT_NOT_FOUND',
  413: 'UPLOAD_TOO_LARGE',
  429: 'RATE_LIMITED',
  503: 'SERVICE_UNAVAILABLE',
};

export function resolveInput(inputPath: string, config: Config): PublishInput {
  if (config.resolvedConfig.apis?.[inputPath]) {
    const api = getAliasOrPath(config, inputPath);
    return { kind: 'alias', folder: path.dirname(api.path), api };
  }
  if (!existsSync(inputPath)) {
    throw new PublishFailure('INVALID_ARGUMENTS', `${inputPath} does not exist.`);
  }
  if (statSync(inputPath).isFile()) {
    return {
      kind: 'file',
      folder: path.dirname(realpathSync(inputPath)),
      api: getAliasOrPath(config, inputPath),
    };
  }

  const folder = realpathSync(inputPath);
  checkDocsFolder(folder, inputPath);
  return { kind: 'folder', folder };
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

// Whether `folder` is in a checkout of a Redocly-hosted project, made by `redocly project clone`.
export async function isProjectClone(folder: string): Promise<boolean> {
  if (!isInGitRepository(folder)) {
    return false;
  }

  const origin = await runGit(['-C', folder, 'remote', 'get-url', 'origin'], { capture: true });
  return origin.code === 0 && Boolean(parseProjectGitUrl(origin.output));
}

export function isInGitRepository(folder: string): boolean {
  for (let current = folder; ; current = path.dirname(current)) {
    if (existsSync(path.join(current, '.git'))) {
      return true;
    }
    if (current === path.dirname(current)) {
      return false;
    }
  }
}

// The failure for an error of an API call. Throws again an error that did not come from the API.
export function apiFailure(
  error: unknown,
  credentials: PlatformCredentials,
  platformUrl: string
): PublishFailure {
  if (error instanceof PlatformConnectionError) {
    return new PublishFailure('SERVICE_UNAVAILABLE', error.message);
  }
  if (!(error instanceof PlatformApiError)) {
    throw error;
  }
  if (error.status === 401) {
    return 'apiKey' in credentials
      ? new PublishFailure('INVALID_API_KEY', 'The API key in REDOCLY_AUTHORIZATION was refused.')
      : loginRequired(platformUrl);
  }

  const { code, repositoryUrl, retryAfterSeconds } = error.details;
  return new PublishFailure(code ?? STATUS_CODES[error.status] ?? 'SERVER_ERROR', error.message, {
    retryAfterSeconds,
    repositoryUrl,
  });
}

export function loginRequired(platformUrl: string): PublishFailure {
  return new PublishFailure('LOGIN_REQUIRED', notLoggedInMessage(platformUrl), {
    humanAction: LOGIN_REQUIRED_ACTION,
  });
}

export function formatBuildError(buildError: BuildErrorResponse): string {
  const location = [buildError.file, buildError.line].filter(Boolean).join(':');
  return `  ${location ? `${location} ` : ''}${buildError.message}\n`;
}

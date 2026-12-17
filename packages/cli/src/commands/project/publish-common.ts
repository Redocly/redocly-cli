import { isPlainObject, parseYaml, type Config } from '@redocly/openapi-core';
import {
  findProjectBySlug,
  findProjectInOrganization,
  parseProjectGitUrl,
  PlatformApiError,
  PlatformConnectionError,
  type BuildErrorResponse,
  type PlatformCredentials,
  type PublishClientOptions,
  type ResolvedHostedProject,
} from '@redocly/platform-integration';
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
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
  | 'ORGANIZATION_REQUIRED'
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

export type ProjectField = {
  id: string;
  slug: string;
  organizationId: string;
  organizationSlug: string;
  residency: string;
  // `<organizationSlug>/<slug>`: the `--project` value that also works with an API key.
  ref: string;
  linkedBy: 'flag';
  gitConnected?: boolean;
  repositoryUrl?: string;
};

export type PublishInput = {
  kind: 'folder' | 'file' | 'alias';
  folder: string;
  api?: Entrypoint;
};

type HumanAction = { type: 'confirm'; message: string };

const LOGIN_REQUIRED_ACTION: HumanAction = {
  type: 'confirm',
  message: 'Ask the person to run `redocly login` in a terminal, then run this command again.',
};

export class PublishFailure extends Error {
  constructor(
    public code: OutputErrorCode,
    message: string,
    public details: {
      humanAction?: HumanAction;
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

export async function isProjectClone(folder: string): Promise<boolean> {
  if (!isInGitRepository(folder)) {
    return false;
  }

  // Git exits 2 when the repository has no `origin` remote.
  const origin = await readGit(folder, ['remote', 'get-url', 'origin'], [0, 2]);
  return origin.code === 0 && Boolean(parseProjectGitUrl(origin.output));
}

// Throws GIT_FAILED when git is missing or exits with a code that is not in `expectedCodes`.
export async function readGit(folder: string, args: string[], expectedCodes = [0]) {
  const gitFailed = new PublishFailure(
    'GIT_FAILED',
    `Git could not read ${folder}. Run \`git status\` there to see why.`
  );
  const result = await runGit(['-C', folder, ...args], { capture: true }).catch(() => {
    throw gitFailed;
  });
  if (!expectedCodes.includes(result.code)) {
    throw gitFailed;
  }

  return result;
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

// `--project <organization>/<project>` needs no organization list. A bare project slug is looked up
// in the organizations of the session; an API key cannot list them.
export async function findProject(
  projectOption: string,
  options: PublishClientOptions
): Promise<ResolvedHostedProject> {
  const slashIndex = projectOption.indexOf('/');
  if (slashIndex !== -1) {
    return findProjectInOrganization({
      ...options,
      organizationSlug: projectOption.slice(0, slashIndex),
      projectSlug: projectOption.slice(slashIndex + 1),
    });
  }
  if ('apiKey' in options) {
    throw new PublishFailure(
      'ORGANIZATION_REQUIRED',
      `With an API key, name the organization of the project: \`--project <organization>/${projectOption}\`. To see the value, run \`redocly project status --project ${projectOption}\` after \`redocly login\`, with no REDOCLY_AUTHORIZATION.`,
      {
        humanAction: {
          type: 'confirm',
          message: `Ask the person for the organization of project ${projectOption}, then run this command again with \`--project <organization>/${projectOption}\`.`,
        },
      }
    );
  }

  return findProjectBySlug({ ...options, slug: projectOption });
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

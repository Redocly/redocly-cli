import { AbortFlowError, logger, type Config } from '@redocly/openapi-core';
import {
  getPlatformCredentials,
  getPlatformUrl,
  getProjectStatus,
  PlatformApiError,
  PlatformConnectionError,
  readTemporaryProject,
  type BuildErrorResponse,
  type ProjectStatusResponse,
} from '@redocly/platform-integration';

import type { CommandArgs } from '../../wrapper.js';
import { linkOf, resolveProject, withLinkHint } from './link.js';
import {
  apiFailure,
  credentialsFailure,
  failure,
  formatBuildError,
  projectField,
  readMode,
  residencyFailure,
  resolveInput,
  runOptions,
  type OutputError,
  type ProjectField,
  type ProjectLink,
  type PublishInput,
} from './publish-common.js';
import { readLease, storagePathOf } from './temporary-project.js';

export type ProjectStatusArgv = {
  path?: string;
  project?: string;
  residency?: string;
  config?: string;
  format: 'stylish' | 'json';
};

type StatusOutput = {
  ok: boolean;
  error?: OutputError;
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
  publishState?: ProjectStatusResponse['publishState'] | 'claimed' | 'expired';
  siteUrl?: string;
  claimUrl?: string;
  expiresAt?: string;
  commitSha?: string;
  buildUrl?: string;
  buildErrors?: BuildErrorResponse[];
  buildErrorCount?: number;
};

// Reports the login, the project and the state of production. Exits 0 for `ok: true` and 1 otherwise.
export async function handleProjectStatus({
  argv,
  config,
  version,
}: CommandArgs<ProjectStatusArgv>) {
  const output = await readStatus(argv, config, version).catch(residencyFailure);

  printOutput(output, argv, config);

  if (!output.ok) {
    throw new AbortFlowError();
  }
}

async function readStatus(
  argv: ProjectStatusArgv,
  config: Config,
  version: string
): Promise<StatusOutput> {
  const inputPath = argv.path ?? '.';
  const input = resolveInput(inputPath, config);
  if (!input) {
    return failure('INVALID_ARGUMENTS', `${inputPath} does not exist.`);
  }
  const mode = await readMode(input.folder);
  if (typeof mode !== 'string') {
    return mode;
  }

  const platformUrl = getPlatformUrl(config, argv.residency);
  const source = await resolveProject(argv.project, input, platformUrl);
  if (source && 'ok' in source) {
    return { ok: false, error: source.error };
  }
  const credentials = await getPlatformCredentials(
    platformUrl,
    version,
    source && {
      organization: source.organization,
      project: source.project,
      command: 'project status',
    }
  ).catch(credentialsFailure);
  if (credentials && 'ok' in credentials) {
    return withLinkHint(credentials, source);
  }
  const login: StatusOutput['login'] = credentials
    ? {
        loggedIn: true,
        method: 'apiKey' in credentials ? 'api-key' : 'session',
        residency: platformUrl,
      }
    : { loggedIn: false };
  const localStatus = {
    ok: true,
    login,
    mode,
    input: { path: inputPath, kind: input.kind },
    project: null,
    canPublishProd: false,
  };

  const temporary = source ? undefined : readTemporaryProject(storagePathOf(input), platformUrl);
  if (temporary) {
    const lease = await readLease(temporary, { platformUrl, version, command: 'project status' });
    if ('ok' in lease) {
      return lease;
    }
    if (lease.state === 'claimed') {
      logger.info(claimedMessage(argv, platformUrl, login.loggedIn));
      return {
        ...localStatus,
        project: {
          id: lease.projectId,
          slug: lease.projectSlug,
          organizationId: lease.organizationId,
          organizationSlug: lease.organizationSlug,
          residency: platformUrl,
          link: { kind: 'temporary' },
        },
        publishState: 'claimed',
      };
    }
    if (lease.state === 'live') {
      const { status } = lease;
      return {
        ...localStatus,
        project: projectField(status, platformUrl, { kind: 'temporary' }),
        ...stateFields(status),
        claimUrl: temporary.claimUrl,
        expiresAt: temporary.expiresAt,
      };
    }
    logger.info(
      `The temporary project of this input expired.${credentials ? '' : ' The next publish creates a new one.'}\n`
    );
    return { ...localStatus, publishState: 'expired' };
  }
  if (!source) {
    return { ...localStatus, publishState: 'unpublished' };
  }
  if (!credentials) {
    return localStatus;
  }

  try {
    const status = await getProjectStatus({
      platformUrl,
      version,
      ...credentials,
      organization: source.organization,
      project: source.project,
      command: 'project status',
    });

    return {
      ...localStatus,
      login: {
        ...login,
        organizationId: status.organizationId,
        organizationSlug: status.organizationSlug,
      },
      project: projectField(status, platformUrl, linkOf(source, status, input)),
      canPublishProd: status.canPublishProd,
      ...stateFields(status),
    };
  } catch (error) {
    // An expired session is a state, not an error.
    if (error instanceof PlatformApiError && error.status === 401 && !('apiKey' in credentials)) {
      return { ...localStatus, login: { loggedIn: false } };
    }
    if (!(error instanceof PlatformApiError || error instanceof PlatformConnectionError)) {
      throw error;
    }
    return withLinkHint(apiFailure(error, credentials, platformUrl), source);
  }
}

function claimedMessage(argv: ProjectStatusArgv, platformUrl: string, isLoggedIn: boolean): string {
  const publishCommand = ['redocly project publish', argv.path, '--prod'].filter(Boolean).join(' ');
  return `Someone claimed the temporary project of this input. ${isLoggedIn ? '' : `Run \`redocly login --residency ${platformUrl}\` first. `}Run \`${publishCommand}${runOptions(argv)}\` to link the input to the claimed project.\n`;
}

function stateFields(status: ProjectStatusResponse) {
  return {
    publishState: status.publishState,
    siteUrl: status.siteUrl,
    commitSha: status.commitSha,
    buildUrl: status.buildUrl,
    buildErrors: status.buildErrors,
    buildErrorCount: status.buildErrorCount,
  };
}

function printOutput(output: StatusOutput, argv: ProjectStatusArgv, config: Config) {
  if (argv.format === 'json') {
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
  if (project) {
    logger.output(`Link: ${describeLink(project.link)}\n`);
  }
  logger.output(
    `State: ${publishState ?? `unknown. Run \`redocly login --residency ${getPlatformUrl(config, argv.residency)}\` to read it.`}\n`
  );
  if (siteUrl) {
    logger.output(`Site: ${siteUrl}\n`);
  }
  if (output.claimUrl) {
    logger.output(`Expires: ${output.expiresAt}\nClaim: ${output.claimUrl}\n`);
  }
  for (const buildError of output.buildErrors ?? []) {
    logger.output(formatBuildError(buildError));
  }
}

function describeLink(link: ProjectLink): string {
  if (link.kind === 'temporary') {
    return 'temporary project';
  }
  if (link.kind !== 'none') {
    return link.path;
  }
  switch (link.reason) {
    case 'not-linked':
      return 'none';
    case 'linked-to-another-project':
      return `none, ${link.path} links ${link.linkedProject}`;
    case 'file-links-another-input':
      return `none, ${link.path} links another input`;
    case 'invalid-link':
      return `none, ${link.path} is not a valid project link`;
    case 'wrong-organization':
      return `none, ${link.path} links a project in another residency`;
  }
}

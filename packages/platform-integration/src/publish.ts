import { pause } from '@redocly/openapi-core';
import { brotliCompressSync, constants } from 'node:zlib';

import {
  OrganizationsApi,
  PlatformApiClient,
  PlatformApiError,
  PlatformConnectionError,
  ProjectsApi,
  PublishesApi,
  TemporaryProjectsApi,
} from './api/api-client.js';
import { createAuthHeaders, type PlatformCredentials } from './api/auth-headers.js';
import type { PublishResponse } from './api/types.js';
import type { HostedProject, HostedProjectOptions } from './hosted-project.js';
import { retryUntilConditionMet } from './utils/retry-until-condition-met.js';

const CREATE_ATTEMPTS = 3;
const MAX_CREATE_RETRY_PAUSE_MS = 10_000;
const POLL_INTERVAL_MS = 3000;
const WAIT_TIMEOUT_MS = 10 * 60 * 1000;
// The default quality, 11, takes seconds for each megabyte.
const BROTLI_OPTIONS = { params: { [constants.BROTLI_PARAM_QUALITY]: 4 } };

export type PublishClientOptions = PlatformCredentials & {
  platformUrl: string;
  version?: string;
};

export type PublishFile = {
  path: string;
  // Called once for each file, so that only the compressed content stays in memory.
  read: () => Buffer;
};

// `organization` and `project` may be ids or slugs. Works with a session and with an API key.
export function getProjectStatus({
  organization,
  project,
  command,
  ...options
}: PublishClientOptions & HostedProject & { command: string }) {
  return createApis(options, command).publishes.getProjectStatus(organization, project);
}

// The organizations of a `redocly login` session, at most 100.
export function listOrganizations(options: Omit<HostedProjectOptions, 'organization' | 'project'>) {
  return createApis(options).organizations.list();
}

// The newest projects of the organization that the credentials can see, at most `limit`.
export function listProjects({
  organization,
  limit,
  ...options
}: PublishClientOptions & { organization: string; limit: number }) {
  return createApis(options).projects.list(organization, limit);
}

// Creates a project whose first commit is the empty tree. The server derives the slug from `name`.
export function createEmptyProject({
  organization,
  name,
  ...options
}: Omit<HostedProjectOptions, 'project'> & { name?: string }) {
  return createApis(options).projects.createEmpty(organization, name);
}

// Creates a project with no login. It expires unless a person claims it.
export function createTemporaryProject({
  platformUrl,
  version,
  name,
}: {
  platformUrl: string;
  version?: string;
  name: string;
}) {
  const client = new PlatformApiClient('project publish', version);
  return new TemporaryProjectsApi(client, platformUrl, {}).create(name);
}

// Sends the create call again after a `503` or a lost connection, at most 2 times: the same files on
// an unchanged head return the same publish. Before it sends the call again, waits for the
// `Retry-After` of the `503`, at most 10 seconds.
export async function createPublish({
  organization,
  project,
  files,
  ...options
}: PublishClientOptions & HostedProject & { files: PublishFile[] }) {
  const { publishes } = createApis(options);
  const compressedFiles = files.map((file) => ({
    path: file.path,
    content: new Blob([brotliCompressSync(file.read(), BROTLI_OPTIONS)]),
  }));

  for (let attempt = 1; ; attempt++) {
    try {
      return await publishes.create(organization, project, compressedFiles);
    } catch (error) {
      const isUnavailable = error instanceof PlatformApiError && error.status === 503;
      if (
        attempt === CREATE_ATTEMPTS ||
        !(isUnavailable || error instanceof PlatformConnectionError)
      ) {
        throw error;
      }
      const retryAfterMs = (isUnavailable ? (error.details.retryAfterSeconds ?? 0) : 0) * 1000;
      await pause(Math.min(retryAfterMs, MAX_CREATE_RETRY_PAUSE_MS));
    }
  }
}

// Polls every 3 seconds until the publish is not `building`. A `503`, a `429` or a lost connection
// does not end the wait. After 10 minutes, resolves with the publish that is still `building`.
export async function waitForPublish({
  organization,
  project,
  publish,
  ...options
}: PublishClientOptions & HostedProject & { publish: PublishResponse }) {
  const { publishes } = createApis(options);
  const startTime = Date.now();
  let lastPublish = publish;

  return retryUntilConditionMet({
    operation: async () => {
      try {
        lastPublish = await publishes.get(organization, project, publish.id);
      } catch (error) {
        const isThrottled =
          error instanceof PlatformApiError && (error.status === 429 || error.status === 503);
        if (!(isThrottled || error instanceof PlatformConnectionError)) {
          throw error;
        }
      }
      return lastPublish;
    },
    // The condition ends the wait at the timeout, so a timeout is a result and not an error.
    condition: (result) =>
      result.status !== 'building' || Date.now() - startTime >= WAIT_TIMEOUT_MS,
    retryTimeoutMs: Infinity,
    retryIntervalMs: POLL_INTERVAL_MS,
  });
}

function createApis(
  { platformUrl, version, ...credentials }: PublishClientOptions,
  command = 'project publish'
) {
  const client = new PlatformApiClient(command, version);
  const authHeaders = createAuthHeaders(credentials);

  return {
    organizations: new OrganizationsApi(client, platformUrl, authHeaders),
    projects: new ProjectsApi(client, platformUrl, authHeaders),
    publishes: new PublishesApi(client, platformUrl, authHeaders),
  };
}

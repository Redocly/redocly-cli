import { pause } from '@redocly/openapi-core';
import { brotliCompressSync, constants } from 'node:zlib';

import {
  PlatformApiClient,
  PlatformApiError,
  PlatformConnectionError,
  PublishesApi,
} from './api/api-client.js';
import { createAuthHeaders, type PlatformCredentials } from './api/auth-headers.js';
import type { PublishResponse } from './api/types.js';
import type { HostedProject } from './hosted-project.js';
import { retryUntilConditionMet } from './utils/retry-until-condition-met.js';

const CREATE_ATTEMPTS = 3;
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
  return createApi(options, command).getProjectStatus(organization, project);
}

// Sends the create call again after a `503` or a lost connection, at most 2 times: the same files on
// an unchanged head return the same publish.
export async function createPublish({
  organization,
  project,
  files,
  ...options
}: PublishClientOptions & HostedProject & { files: PublishFile[] }) {
  const publishes = createApi(options, 'project publish');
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
      await pause((isUnavailable ? (error.details.retryAfterSeconds ?? 0) : 0) * 1000);
    }
  }
}

// Polls every 3 seconds until the publish is not `building`. After a `503`, a `429` or a lost
// connection, also waits for `Retry-After`, at most until the timeout, and polls again. After 10
// minutes, resolves with the publish that is still `building`.
export async function waitForPublish({
  organization,
  project,
  publish,
  ...options
}: PublishClientOptions & HostedProject & { publish: PublishResponse }) {
  const publishes = createApi(options, 'project publish');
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
        const retryAfterMs = (isThrottled ? (error.details.retryAfterSeconds ?? 0) : 0) * 1000;
        const remainingMs = Math.max(0, WAIT_TIMEOUT_MS - (Date.now() - startTime));
        await pause(Math.min(retryAfterMs, remainingMs));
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

function createApi(
  { platformUrl, version, ...credentials }: PublishClientOptions,
  command: string
) {
  const client = new PlatformApiClient(command, version);

  return new PublishesApi(client, platformUrl, createAuthHeaders(credentials));
}

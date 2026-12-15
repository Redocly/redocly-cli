import { pause } from '@redocly/openapi-core';
import { brotliCompressSync } from 'node:zlib';

import {
  OrganizationsApi,
  PlatformApiClient,
  PlatformApiError,
  PlatformConnectionError,
  ProjectsApi,
  PublishesApi,
} from './api/api-client.js';
import { createAuthHeaders, type PlatformCredentials } from './api/auth-headers.js';
import type { ProjectStatusResponse, PublishResponse } from './api/types.js';
import type { ResolvedHostedProject } from './hosted-project.js';

const CREATE_ATTEMPTS = 3;
const POLL_INTERVAL_MS = 3000;
const WAIT_TIMEOUT_MS = 10 * 60 * 1000;

export type PublishClientOptions = PlatformCredentials & {
  platformUrl: string;
  version?: string;
  // Sent as `x-redocly-anonymous-id` for attribution.
  anonymousId?: string;
};

export type PublishFile = {
  // Relative to the published folder, with `/` separators.
  path: string;
  content: Buffer;
};

// The project with this slug in the organizations of the caller.
// Throws `PlatformApiError` with status 404 when there is none.
export async function findProjectBySlug({
  slug,
  ...options
}: PublishClientOptions & { slug: string }): Promise<ResolvedHostedProject> {
  const { organizations, projects } = createApis(options);
  const found = await Promise.all(
    (await organizations.list()).map(async (organization) => ({
      organization,
      // A project slug is unique, so an organization that does not let the caller list it has no match.
      project: await projects.findBySlug(organization.id, slug).catch((error) => {
        if (error instanceof PlatformApiError && error.status === 403) return undefined;
        throw error;
      }),
    }))
  );
  const match = found.find(({ project }) => project);
  if (!match?.project) {
    throw new PlatformApiError(`Project "${slug}" was not found in your organizations.`, 404);
  }

  return {
    platformUrl: options.platformUrl,
    organization: match.organization.id,
    project: match.project.id,
    organizationSlug: match.organization.slug,
    projectSlug: match.project.slug,
  };
}

// The state of production and whether this caller may publish to it.
export async function getProjectStatus({
  organization,
  project,
  ...options
}: PublishClientOptions & ResolvedHostedProject) {
  return createApis(options).publishes.getProjectStatus(organization, project);
}

// Uploads `files` as a full snapshot of production. Before it sends a file, it refuses what the API
// would refuse, with the `PlatformApiError` the API would give: `GIT_CONNECTED` with `repositoryUrl`,
// `NOT_ALLOWED`, and `UPLOAD_TOO_LARGE` when the compressed files are over the limits of the project.
// Sends the create call again after a `503` or a lost connection, at most 2 times.
// The call is idempotent: the same files on an unchanged head return the same publish.
export async function createPublish({
  organization,
  project,
  files,
  ...options
}: PublishClientOptions & ResolvedHostedProject & { files: PublishFile[] }) {
  const { publishes } = createApis(options);
  const status = await publishes.getProjectStatus(organization, project);
  checkCanPublish(status);
  const compressedFiles = files.map((file) => ({
    path: file.path,
    content: brotliCompressSync(file.content),
  }));
  checkUploadSize(compressedFiles, status.limits);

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

function checkCanPublish({ gitConnected, repositoryUrl, canPublishProd }: ProjectStatusResponse) {
  if (gitConnected) {
    throw new PlatformApiError(
      `The project gets its files from ${repositoryUrl}. Push your changes to that repository instead.`,
      409,
      { code: 'GIT_CONNECTED', repositoryUrl }
    );
  }
  if (!canPublishProd) {
    throw new PlatformApiError(
      'Publishing to production needs an organization owner, a project admin, or an API key with write access to the project.',
      403,
      { code: 'NOT_ALLOWED' }
    );
  }
}

// The multipart body is a little larger than the sum of the compressed files.
function checkUploadSize(
  files: PublishFile[],
  { maxBytes, maxFiles }: ProjectStatusResponse['limits']
) {
  const size = files.reduce((total, file) => total + file.content.length, 0);
  if (size > maxBytes || (maxFiles !== null && files.length > maxFiles)) {
    throw new PlatformApiError(
      `The compressed files to publish are ${size} bytes in ${files.length} files. The limit is ${maxBytes} bytes${maxFiles === null ? '' : ` in ${maxFiles} files`}.`,
      413,
      { code: 'UPLOAD_TOO_LARGE' }
    );
  }
}

// Polls the publish every 3 seconds, or after `Retry-After` when rate limited or unavailable, until it
// is not `building` or 10 minutes have passed. A `503` or a lost connection does not end the wait.
// Returns the last publish read: still `building` after 10 minutes.
export async function waitForPublish({
  organization,
  project,
  publish,
  ...options
}: PublishClientOptions & ResolvedHostedProject & { publish: PublishResponse }) {
  const { publishes } = createApis(options);
  const startedAt = Date.now();
  let delayMs = POLL_INTERVAL_MS;

  while (publish.status === 'building' && Date.now() - startedAt < WAIT_TIMEOUT_MS) {
    await pause(delayMs);
    try {
      publish = await publishes.get(organization, project, publish.id);
      delayMs = POLL_INTERVAL_MS;
    } catch (error) {
      if (error instanceof PlatformConnectionError) {
        delayMs = POLL_INTERVAL_MS;
        continue;
      }
      if (!(error instanceof PlatformApiError && [429, 503].includes(error.status))) throw error;
      delayMs = Math.max(POLL_INTERVAL_MS, (error.details.retryAfterSeconds ?? 0) * 1000);
    }
  }

  return publish;
}

function createApis({ platformUrl, version, anonymousId, ...credentials }: PublishClientOptions) {
  const client = new PlatformApiClient('project publish', version, anonymousId);
  const authHeaders = createAuthHeaders(credentials);

  return {
    organizations: new OrganizationsApi(client, platformUrl, authHeaders),
    projects: new ProjectsApi(client, platformUrl, authHeaders),
    publishes: new PublishesApi(client, platformUrl, authHeaders),
  };
}

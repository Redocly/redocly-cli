import { HandledError } from '@redocly/openapi-core';

import { createAuthHeaders } from '../../api/auth-headers.js';
import { DEFAULT_FETCH_TIMEOUT } from '../../utils/constants.js';
import type { RemoteScorecardAndPlugins, Project } from '../types.js';

// The plugins bundle is a file download, which can take longer than an API call.
const PLUGINS_FETCH_TIMEOUT = 30_000;

export type RemoteScorecardErrorReason =
  | 'forbidden'
  | 'not-found'
  | 'not-configured'
  | 'unreachable';

// Tells apart why the remote scorecard could not be fetched.
export class RemoteScorecardError extends HandledError {
  constructor(
    message: string,
    public readonly reason: RemoteScorecardErrorReason
  ) {
    super(message);
  }
}

export type FetchRemoteScorecardAndPluginsParams = {
  projectUrl: string;
  auth: string;
  isApiKey?: boolean;
  // Tells the platform which client sends the project request, for example `redocly-cli/2.0.0`.
  client?: string;
  // Receives a line for each step of the fetch, for step-by-step debugging.
  onDebug?: (message: string) => void;
  // Sends both requests instead of the global `fetch`, for example to apply the caller's proxy settings.
  fetch?: typeof globalThis.fetch;
};

export async function fetchRemoteScorecardAndPlugins({
  projectUrl,
  auth,
  isApiKey = false,
  client,
  onDebug,
  fetch = globalThis.fetch,
}: FetchRemoteScorecardAndPluginsParams): Promise<RemoteScorecardAndPlugins> {
  const parsedProjectUrl = parseProjectUrl(projectUrl);

  if (!parsedProjectUrl) {
    throw new RemoteScorecardError(`Invalid project URL format: ${projectUrl}`, 'not-found');
  }

  try {
    const project = await fetchProjectConfigBySlugs({
      ...parsedProjectUrl,
      auth,
      isApiKey,
      client,
      onDebug,
      fetch,
    });

    if (!project.config) {
      throw new RemoteScorecardError(
        'The project has no production build yet. Publish the project and try again.',
        'not-configured'
      );
    }

    const scorecard = project.config.scorecardClassic || project.config.scorecard;

    if (!scorecard) {
      throw new RemoteScorecardError('No scorecard configuration found.', 'not-configured');
    }

    const pluginsUrl = project.pluginsUrl ?? undefined;
    const plugins = pluginsUrl ? await fetchPlugins(pluginsUrl, fetch, onDebug) : undefined;

    return { scorecard, plugins, pluginsUrl };
  } catch (error: unknown) {
    if (error instanceof RemoteScorecardError) {
      throw error;
    }

    throw new RemoteScorecardError(
      error instanceof Error ? error.message : String(error),
      'unreachable'
    );
  }
}

function parseProjectUrl(
  projectUrl: string
): { residency: string; orgSlug: string; projectSlug: string } | undefined {
  const url = new URL(projectUrl);
  const match = url.pathname.match(/\/org\/(?<orgSlug>[^/]+)\/project\/(?<projectSlug>[^/]+)/);

  if (!match?.groups) {
    return;
  }

  const { orgSlug, projectSlug } = match.groups;

  return {
    residency: url.origin,
    orgSlug,
    projectSlug,
  };
}

async function fetchProjectConfigBySlugs({
  residency,
  orgSlug,
  projectSlug,
  auth,
  isApiKey,
  client,
  onDebug,
  fetch,
}: {
  residency: string;
  orgSlug: string;
  projectSlug: string;
  auth: string;
  isApiKey: boolean;
  client?: string;
  onDebug?: (message: string) => void;
  fetch: typeof globalThis.fetch;
}): Promise<Project> {
  const projectUrl = new URL(
    `${residency}/api/orgs/${orgSlug}/projects/${projectSlug}?include=config&include=pluginsUrl`
  );
  const projectResponse = await fetch(projectUrl, {
    headers: {
      ...createAuthHeaders(isApiKey ? { apiKey: auth } : { accessToken: auth }),
      ...(client && { 'x-redocly-client': client }),
    },
    signal: AbortSignal.timeout(DEFAULT_FETCH_TIMEOUT),
  });

  onDebug?.(`Project fetch response status: ${projectResponse.status}`);

  if (projectResponse.status === 401 || projectResponse.status === 403) {
    onDebug?.(`Authentication failed with status ${projectResponse.status}.`);
    onDebug?.('Check that your credentials are valid and have the necessary permissions.');
    throw new RemoteScorecardError(
      `Unauthorized access to project: ${projectSlug}. Please check your credentials.`,
      'forbidden'
    );
  }

  if (projectResponse.status !== 200) {
    throw new RemoteScorecardError(
      `Failed to fetch project: ${projectSlug}. Status: ${projectResponse.status}`,
      projectResponse.status === 404 ? 'not-found' : 'unreachable'
    );
  }

  onDebug?.('Successfully received project configuration.');

  return projectResponse.json();
}

// A plugins bundle that cannot be fetched is treated as no plugins.
async function fetchPlugins(
  pluginsUrl: string,
  fetch: typeof globalThis.fetch,
  onDebug?: (message: string) => void
): Promise<string | undefined> {
  onDebug?.(`Fetching plugins from: ${pluginsUrl}`);

  try {
    const pluginsResponse = await fetch(pluginsUrl, {
      signal: AbortSignal.timeout(PLUGINS_FETCH_TIMEOUT),
    });

    onDebug?.(`Plugins fetch response status: ${pluginsResponse.status}`);

    if (pluginsResponse.status !== 200) {
      onDebug?.('Failed to fetch plugins');
      return;
    }

    return await pluginsResponse.text();
  } catch (error) {
    onDebug?.(`Error fetching plugins: ${error instanceof Error ? error.message : String(error)}`);
    return;
  }
}

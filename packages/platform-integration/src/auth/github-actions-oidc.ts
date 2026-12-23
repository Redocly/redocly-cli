import {
  OidcCredentialsApi,
  PlatformApiClient,
  PlatformApiError,
  PlatformConnectionError,
} from '../api/api-client.js';
import { DEFAULT_FETCH_TIMEOUT } from '../utils/constants.js';
import type { PlatformCredentialsOptions } from './types.js';

// A short-lived API key for the project, which the OIDC token of the GitHub Actions job is
// exchanged for; undefined outside a job that can request the token (`id-token: write`).
export async function exchangeGitHubActionsToken({
  platformUrl,
  version,
  organization,
  project,
  command,
}: PlatformCredentialsOptions & { platformUrl: string; version: string }): Promise<
  string | undefined
> {
  const requestUrl = process.env.ACTIONS_ID_TOKEN_REQUEST_URL;
  const requestToken = process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;

  if (!requestUrl || !requestToken) {
    return undefined;
  }

  const client = new PlatformApiClient(command, version);
  const audience = new URL(platformUrl).origin;
  const idToken = await requestGitHubIdToken(client, requestUrl, requestToken, audience);
  const { apiKey } = await new OidcCredentialsApi(client, platformUrl, {}).exchange(
    organization,
    project,
    idToken
  );

  return apiKey;
}

async function requestGitHubIdToken(
  client: PlatformApiClient,
  requestUrl: string,
  requestToken: string,
  audience: string
): Promise<string> {
  const url = new URL(requestUrl);
  url.searchParams.set('audience', audience);

  try {
    const response = await client.request(url.toString(), {
      method: 'GET',
      headers: { Authorization: `bearer ${requestToken}` },
      timeout: DEFAULT_FETCH_TIMEOUT,
      redirect: 'error',
    });

    if (!response.ok) {
      throw new PlatformApiError(`${response.statusText || 'Unknown error'}.`, response.status);
    }

    const { value } = await response.json();

    if (typeof value !== 'string' || !value) {
      throw new Error('The response has no token.');
    }

    return value;
  } catch (err) {
    const message = `Failed to get the GitHub OIDC token. ${err instanceof Error ? err.message : String(err)}`;

    if (err instanceof PlatformApiError) {
      throw new PlatformApiError(message, err.status);
    }
    if (err instanceof PlatformConnectionError) {
      throw new PlatformConnectionError(message);
    }
    throw new Error(message);
  }
}

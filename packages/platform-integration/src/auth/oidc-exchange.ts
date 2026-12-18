import { OidcCredentialsApi, PlatformApiClient, PlatformApiError } from '../api/api-client.js';
import { DEFAULT_FETCH_TIMEOUT } from '../utils/constants.js';
import type { PlatformCredentialsOptions } from './types.js';

const ONE_EXCHANGE_HINT =
  'A token from REDOCLY_ID_TOKEN works for one command. Use `push --wait-for-deployment`, or run `push-status` in another job.';

// A short-lived API key for the project, which an OIDC token of the CI job is exchanged for: the
// token in `REDOCLY_ID_TOKEN`, or the token that a GitHub Actions job requests (`id-token: write`).
// Undefined outside such a job.
export async function exchangeOidcToken({
  platformUrl,
  version,
  organization,
  project,
  command,
}: PlatformCredentialsOptions & { platformUrl: string; version: string }): Promise<
  string | undefined
> {
  const client = new PlatformApiClient(command, version);
  const exchange = (idToken: string) =>
    new OidcCredentialsApi(client, platformUrl, {}).exchange(organization, project, idToken);

  const providedToken = process.env.REDOCLY_ID_TOKEN?.trim();
  if (providedToken) {
    try {
      return (await exchange(providedToken)).apiKey;
    } catch (err) {
      throw err instanceof PlatformApiError && err.status === 401
        ? new PlatformApiError(`${err.message} ${ONE_EXCHANGE_HINT}`, err.status)
        : err;
    }
  }

  const requestUrl = process.env.ACTIONS_ID_TOKEN_REQUEST_URL;
  const requestToken = process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;

  if (!requestUrl || !requestToken) {
    return undefined;
  }

  const audience = new URL(platformUrl).origin;
  const idToken = await requestGitHubIdToken(client, requestUrl, requestToken, audience);

  return (await exchange(idToken)).apiKey;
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
    const message = `Failed to get the GitHub OIDC token. ${err.message}`;

    throw err instanceof PlatformApiError
      ? new PlatformApiError(message, err.status)
      : new Error(message);
  }
}

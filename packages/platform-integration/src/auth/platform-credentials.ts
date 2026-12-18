import type { PlatformCredentials } from '../api/auth-headers.js';
import { RedoclyOAuthClient } from './oauth-client.js';
import { exchangeOidcToken } from './oidc-exchange.js';
import type { PlatformCredentialsOptions } from './types.js';

// The API key from `REDOCLY_AUTHORIZATION` when it is set. When a project is given, a short-lived
// key for that project in exchange for the OIDC token of the CI job: the token in
// `REDOCLY_ID_TOKEN`, else the token a GitHub Actions job requests. Otherwise the `redocly login`
// token; undefined when there is none.
export async function getPlatformCredentials(
  platformUrl: string,
  version: string,
  options?: PlatformCredentialsOptions
): Promise<PlatformCredentials | undefined> {
  const apiKey = process.env.REDOCLY_AUTHORIZATION;
  if (apiKey) {
    return { apiKey };
  }

  if (options) {
    const projectKey = await exchangeOidcToken({ platformUrl, version, ...options });
    if (projectKey) {
      return { apiKey: projectKey };
    }
  }

  const accessToken = await new RedoclyOAuthClient(version).getAccessToken(platformUrl);

  return accessToken ? { accessToken } : undefined;
}

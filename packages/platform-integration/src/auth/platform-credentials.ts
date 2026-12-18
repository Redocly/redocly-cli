import { PlatformConnectionError } from '../api/api-client.js';
import type { PlatformCredentials } from '../api/auth-headers.js';
import { exchangeGitHubActionsToken } from './github-actions-oidc.js';
import { RedoclyOAuthClient } from './oauth-client.js';
import type { PlatformCredentialsOptions } from './types.js';

// The platform cannot be reached to check the `redocly login` session.
export class SessionCheckError extends PlatformConnectionError {}

// The API key from `REDOCLY_AUTHORIZATION` when it is set. When a project is given, in a GitHub
// Actions job that can request an OIDC token, a short-lived key for that project. Otherwise the
// `redocly login` token; undefined when there is no usable session. Throws `SessionCheckError`
// when the platform cannot be reached to check the session.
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
    const projectKey = await exchangeGitHubActionsToken({ platformUrl, version, ...options });
    if (projectKey) {
      return { apiKey: projectKey };
    }
  }

  const authState = await new RedoclyOAuthClient(version).getAuthState(platformUrl);
  if (authState.status === 'offline') {
    throw new SessionCheckError(
      `${platformUrl} cannot be reached to check your login. Run this command again.`
    );
  }

  return authState.status === 'authorized' ? { accessToken: authState.token } : undefined;
}

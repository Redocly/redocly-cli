import type { PlatformCredentials } from '../api/auth-headers.js';
import { exchangeGitHubActionsToken } from './github-actions-oidc.js';
import { RedoclyOAuthClient } from './oauth-client.js';

export type CredentialProject = {
  organization: string;
  project: string;
  command: 'push' | 'push-status';
};

// The API key from `REDOCLY_AUTHORIZATION` when it is set. For a project, in a GitHub Actions job
// that can request an OIDC token, a short-lived key for that project. Otherwise the
// `redocly login` token; undefined when there is none.
export async function getPlatformCredentials(
  platformUrl: string,
  version: string,
  project?: CredentialProject
): Promise<PlatformCredentials | undefined> {
  const apiKey = process.env.REDOCLY_AUTHORIZATION;
  if (apiKey) {
    return { apiKey };
  }

  if (project) {
    const projectKey = await exchangeGitHubActionsToken({ platformUrl, version, ...project });
    if (projectKey) {
      return { apiKey: projectKey };
    }
  }

  const accessToken = await new RedoclyOAuthClient(version).getAccessToken(platformUrl);

  return accessToken ? { accessToken } : undefined;
}

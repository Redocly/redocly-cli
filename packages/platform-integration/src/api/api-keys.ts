/**
 * @deprecated Use `getPlatformCredentials`, which also gets a key in a CI job with an OIDC token without one.
 */
export function getApiKeys() {
  if (process.env.REDOCLY_AUTHORIZATION) {
    return process.env.REDOCLY_AUTHORIZATION;
  }

  throw new Error('No api key provided, please use environment variable REDOCLY_AUTHORIZATION.');
}

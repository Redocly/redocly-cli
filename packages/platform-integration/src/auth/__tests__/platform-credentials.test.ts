import { fetch } from 'undici';
import type * as undici from 'undici';

import { RedoclyOAuthClient } from '../oauth-client.js';
import { getPlatformCredentials } from '../platform-credentials.js';

vi.mock('../oauth-client.js');
vi.mock('undici', async (importOriginal) => ({
  ...(await importOriginal<typeof undici>()),
  fetch: vi.fn(),
}));

const project = {
  organization: 'org_01h1s5z6vf2mm1mz3hevnn9va7',
  project: 'prj_01hh1t9sa6gwfv5naz04gr7ehm',
  command: 'push' as const,
};

describe('getPlatformCredentials', () => {
  const getAccessToken = vi.fn();

  beforeEach(() => {
    vi.stubEnv('REDOCLY_AUTHORIZATION', '');
    vi.stubEnv('REDOCLY_ID_TOKEN', '');
    vi.stubEnv('ACTIONS_ID_TOKEN_REQUEST_URL', '');
    vi.stubEnv('ACTIONS_ID_TOKEN_REQUEST_TOKEN', '');
    getAccessToken.mockResolvedValue('token');
    vi.mocked(RedoclyOAuthClient).mockImplementation(function (this: any) {
      this.getAccessToken = getAccessToken;
    } as any);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.mocked(fetch).mockReset();
  });

  it('prefers the API key from REDOCLY_AUTHORIZATION', async () => {
    vi.stubEnv('REDOCLY_AUTHORIZATION', 'sk_1');

    await expect(getPlatformCredentials('https://app.cloud.redocly.com', '2.0.0')).resolves.toEqual(
      { apiKey: 'sk_1' }
    );
    expect(getAccessToken).not.toHaveBeenCalled();
  });

  it('falls back to the login token of the platform URL', async () => {
    await expect(getPlatformCredentials('https://app.cloud.redocly.com', '2.0.0')).resolves.toEqual(
      { accessToken: 'token' }
    );
    expect(RedoclyOAuthClient).toHaveBeenCalledWith('2.0.0');
    expect(getAccessToken).toHaveBeenCalledWith('https://app.cloud.redocly.com');
  });

  it('is undefined without an API key or a login', async () => {
    getAccessToken.mockResolvedValue(null);

    await expect(
      getPlatformCredentials('https://app.cloud.redocly.com', '2.0.0')
    ).resolves.toBeUndefined();
  });

  it('prefers REDOCLY_AUTHORIZATION to the token of REDOCLY_ID_TOKEN', async () => {
    vi.stubEnv('REDOCLY_AUTHORIZATION', 'sk_1');
    vi.stubEnv('REDOCLY_ID_TOKEN', 'gitlab-jwt');

    await expect(
      getPlatformCredentials('https://app.cloud.redocly.com', '2.0.0', project)
    ).resolves.toEqual({ apiKey: 'sk_1' });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('prefers the token of REDOCLY_ID_TOKEN to the GitHub Actions token and the login token', async () => {
    vi.stubEnv('REDOCLY_ID_TOKEN', 'gitlab-jwt');
    vi.stubEnv('ACTIONS_ID_TOKEN_REQUEST_URL', 'https://token.actions.test/token');
    vi.stubEnv('ACTIONS_ID_TOKEN_REQUEST_TOKEN', 'runner-token');
    vi.mocked(fetch).mockResolvedValue(
      new Response(JSON.stringify({ apiKey: 'sk_oidc.a.b' }), { status: 201 }) as never
    );

    await expect(
      getPlatformCredentials('https://app.cloud.redocly.com', '2.0.0', project)
    ).resolves.toEqual({ apiKey: 'sk_oidc.a.b' });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(vi.mocked(fetch).mock.calls[0][0]).toMatch(/\/oidc-credentials$/);
    expect(getAccessToken).not.toHaveBeenCalled();
  });

  it('uses the login token when no API key and no OIDC token is set', async () => {
    await expect(
      getPlatformCredentials('https://app.cloud.redocly.com', '2.0.0', project)
    ).resolves.toEqual({ accessToken: 'token' });
    expect(fetch).not.toHaveBeenCalled();
  });
});

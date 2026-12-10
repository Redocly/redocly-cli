import { exchangeGitHubActionsToken } from '../github-actions-oidc.js';
import { RedoclyOAuthClient } from '../oauth-client.js';
import { getPlatformCredentials } from '../platform-credentials.js';

vi.mock('../github-actions-oidc.js');
vi.mock('../oauth-client.js');

const project = {
  organization: 'org_01h1s5z6vf2mm1mz3hevnn9va7',
  project: 'prj_01hh1t9sa6gwfv5naz04gr7ehm',
  command: 'push' as const,
};

describe('getPlatformCredentials', () => {
  const getAccessToken = vi.fn();

  beforeEach(() => {
    vi.stubEnv('REDOCLY_AUTHORIZATION', '');
    getAccessToken.mockResolvedValue('token');
    vi.mocked(exchangeGitHubActionsToken).mockResolvedValue('sk_oidc.a.b');
    vi.mocked(RedoclyOAuthClient).mockImplementation(function (this: any) {
      this.getAccessToken = getAccessToken;
    } as any);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.mocked(exchangeGitHubActionsToken).mockReset();
  });

  it('prefers the API key from REDOCLY_AUTHORIZATION', async () => {
    vi.stubEnv('REDOCLY_AUTHORIZATION', 'sk_1');

    await expect(getPlatformCredentials('https://app.cloud.redocly.com', '2.0.0')).resolves.toEqual(
      { apiKey: 'sk_1' }
    );
    expect(getAccessToken).not.toHaveBeenCalled();
  });

  it('prefers the API key from REDOCLY_AUTHORIZATION over the OIDC token of a project', async () => {
    vi.stubEnv('REDOCLY_AUTHORIZATION', 'sk_1');

    await expect(
      getPlatformCredentials('https://app.cloud.redocly.com', '2.0.0', project)
    ).resolves.toEqual({ apiKey: 'sk_1' });
    expect(exchangeGitHubActionsToken).not.toHaveBeenCalled();
  });

  it('exchanges the GitHub Actions OIDC token for an API key of the project', async () => {
    await expect(
      getPlatformCredentials('https://app.cloud.redocly.com', '2.0.0', project)
    ).resolves.toEqual({ apiKey: 'sk_oidc.a.b' });
    expect(exchangeGitHubActionsToken).toHaveBeenCalledWith({
      platformUrl: 'https://app.cloud.redocly.com',
      version: '2.0.0',
      ...project,
    });
    expect(getAccessToken).not.toHaveBeenCalled();
  });

  it('does not exchange an OIDC token without a project', async () => {
    await expect(getPlatformCredentials('https://app.cloud.redocly.com', '2.0.0')).resolves.toEqual(
      { accessToken: 'token' }
    );
    expect(exchangeGitHubActionsToken).not.toHaveBeenCalled();
  });

  it('falls back to the login token for a project outside a GitHub Actions job', async () => {
    vi.mocked(exchangeGitHubActionsToken).mockResolvedValue(undefined);

    await expect(
      getPlatformCredentials('https://app.cloud.redocly.com', '2.0.0', project)
    ).resolves.toEqual({ accessToken: 'token' });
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
});

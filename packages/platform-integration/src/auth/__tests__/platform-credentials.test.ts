import { RedoclyOAuthClient, type AuthState } from '../oauth-client.js';
import { getPlatformCredentials, SessionCheckError } from '../platform-credentials.js';

vi.mock('../oauth-client.js');

describe('getPlatformCredentials', () => {
  const getAuthState = vi.fn<(platformUrl: string) => Promise<AuthState>>();

  beforeEach(() => {
    vi.stubEnv('REDOCLY_AUTHORIZATION', '');
    getAuthState.mockResolvedValue({ status: 'authorized', token: 'token' });
    vi.mocked(RedoclyOAuthClient).mockImplementation(function (this: any) {
      this.getAuthState = getAuthState;
    } as any);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('prefers the API key from REDOCLY_AUTHORIZATION', async () => {
    vi.stubEnv('REDOCLY_AUTHORIZATION', 'sk_1');

    await expect(getPlatformCredentials('https://app.cloud.redocly.com', '2.0.0')).resolves.toEqual(
      { apiKey: 'sk_1' }
    );
    expect(getAuthState).not.toHaveBeenCalled();
  });

  it('falls back to the login token of the platform URL', async () => {
    await expect(getPlatformCredentials('https://app.cloud.redocly.com', '2.0.0')).resolves.toEqual(
      { accessToken: 'token' }
    );
    expect(RedoclyOAuthClient).toHaveBeenCalledWith('2.0.0');
    expect(getAuthState).toHaveBeenCalledWith('https://app.cloud.redocly.com');
  });

  it.each<AuthState>([{ status: 'signed-out' }, { status: 'session-expired' }])(
    'is undefined without an API key when the login is $status',
    async (authState) => {
      getAuthState.mockResolvedValue(authState);

      await expect(
        getPlatformCredentials('https://app.cloud.redocly.com', '2.0.0')
      ).resolves.toBeUndefined();
    }
  );

  it('throws a SessionCheckError when the platform cannot be reached to check the login', async () => {
    getAuthState.mockResolvedValue({ status: 'offline' });

    const error = await getPlatformCredentials('https://app.cloud.redocly.com', '2.0.0').catch(
      (error: unknown) => error
    );

    expect(error).toBeInstanceOf(SessionCheckError);
    expect(error).toHaveProperty(
      'message',
      'https://app.cloud.redocly.com cannot be reached to check your login. Run this command again.'
    );
  });
});

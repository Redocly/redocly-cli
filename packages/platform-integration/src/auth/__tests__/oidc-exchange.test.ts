import { fetch } from 'undici';
import type * as undici from 'undici';

import { exchangeOidcToken } from '../oidc-exchange.js';

vi.mock('undici', async (importOriginal) => ({
  ...(await importOriginal<typeof undici>()),
  fetch: vi.fn(),
}));

const target = {
  platformUrl: 'https://app.cloud.redocly.com',
  version: '2.0.0',
  organization: 'org_01h1s5z6vf2mm1mz3hevnn9va7',
  project: 'prj_01hh1t9sa6gwfv5naz04gr7ehm',
  command: 'push' as const,
};

const exchangeResponse = () =>
  new Response(
    JSON.stringify({
      object: 'oidcCredential',
      apiKey: 'sk_oidc.a.b',
      expiresAt: '2026-01-01T01:00:00.000Z',
      oidcTrustId: 'oidct_1',
    }),
    { status: 201 }
  ) as never;

describe('exchangeOidcToken()', () => {
  beforeEach(() => {
    vi.stubEnv('REDOCLY_ID_TOKEN', '');
    vi.stubEnv('ACTIONS_ID_TOKEN_REQUEST_URL', 'https://token.actions.test/token?api-version=2');
    vi.stubEnv('ACTIONS_ID_TOKEN_REQUEST_TOKEN', 'runner-token');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.mocked(fetch).mockReset();
  });

  it('fails when the GitHub token request is refused', async () => {
    vi.mocked(fetch).mockResolvedValue(
      new Response('', { status: 403, statusText: 'Forbidden' }) as never
    );

    await expect(exchangeOidcToken(target)).rejects.toThrow(
      'Failed to get the GitHub OIDC token. Forbidden.'
    );
  });

  it('names the step that failed when the GitHub token response is not JSON', async () => {
    vi.mocked(fetch).mockResolvedValue(new Response('<html>proxy</html>') as never);

    await expect(exchangeOidcToken(target)).rejects.toThrow(
      /^Failed to get the GitHub OIDC token\. /
    );
  });

  it.each(['ACTIONS_ID_TOKEN_REQUEST_URL', 'ACTIONS_ID_TOKEN_REQUEST_TOKEN'])(
    'is undefined without a request when %s is not set',
    async (variable) => {
      vi.stubEnv(variable, '');

      await expect(exchangeOidcToken(target)).resolves.toBeUndefined();
      expect(fetch).not.toHaveBeenCalled();
    }
  );

  it('exchanges the token of REDOCLY_ID_TOKEN as it is, without a GitHub token request', async () => {
    vi.stubEnv('REDOCLY_ID_TOKEN', '  gitlab-jwt\n');
    vi.mocked(fetch).mockResolvedValue(exchangeResponse());

    await expect(exchangeOidcToken(target)).resolves.toBe('sk_oidc.a.b');

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledWith(
      'https://app.cloud.redocly.com/api/orgs/org_01h1s5z6vf2mm1mz3hevnn9va7/projects/prj_01hh1t9sa6gwfv5naz04gr7ehm/oidc-credentials',
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ idToken: 'gitlab-jwt' }) })
    );
  });

  it('is undefined without a request when REDOCLY_ID_TOKEN is blank and there is no GitHub token request', async () => {
    vi.stubEnv('REDOCLY_ID_TOKEN', '  ');
    vi.stubEnv('ACTIONS_ID_TOKEN_REQUEST_URL', '');

    await expect(exchangeOidcToken(target)).resolves.toBeUndefined();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('tells that a token of REDOCLY_ID_TOKEN works for one command when the exchange gets 401', async () => {
    vi.stubEnv('REDOCLY_ID_TOKEN', 'gitlab-jwt');
    vi.mocked(fetch).mockResolvedValue(
      new Response(JSON.stringify({ title: 'This token was already exchanged' }), {
        status: 401,
      }) as never
    );

    await expect(exchangeOidcToken(target)).rejects.toMatchObject({
      status: 401,
      message: expect.stringMatching(
        /^Failed to exchange the OIDC token for an API key\. This token was already exchanged\. A token from REDOCLY_ID_TOKEN works for one command\. Use `push --wait-for-deployment`, or run `push-status` in another job\.$/
      ),
    });
  });

  it('adds no hint to a 401 of the exchange of a GitHub Actions token', async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(new Response(JSON.stringify({ value: 'github-jwt' })) as never)
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ title: 'The token is not valid' }), { status: 401 }) as never
      );

    await expect(exchangeOidcToken(target)).rejects.toThrow(
      /^Failed to exchange the OIDC token for an API key\. The token is not valid\.$/
    );
  });
});

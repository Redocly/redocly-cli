import { fetch } from 'undici';
import type * as undici from 'undici';

import { exchangeGitHubActionsToken } from '../github-actions-oidc.js';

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

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status });
}

function mockGitHubAndExchange(apiKey: string) {
  vi.mocked(fetch).mockImplementation(async (input) => {
    if (new URL(String(input)).host === 'token.actions.test') {
      return jsonResponse(200, { value: 'github-jwt' }) as never;
    }

    return jsonResponse(201, {
      object: 'oidcCredential',
      apiKey,
      expiresAt: '2026-01-01T01:00:00.000Z',
      oidcTrustId: 'oidct_1',
    }) as never;
  });
}

describe('exchangeGitHubActionsToken()', () => {
  beforeEach(() => {
    vi.stubEnv('ACTIONS_ID_TOKEN_REQUEST_URL', 'https://token.actions.test/token?api-version=2');
    vi.stubEnv('ACTIONS_ID_TOKEN_REQUEST_TOKEN', 'runner-token');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.mocked(fetch).mockReset();
  });

  it('exchanges the GitHub token for an API key of the project', async () => {
    mockGitHubAndExchange('sk_oidc.a.b');

    await expect(exchangeGitHubActionsToken(target)).resolves.toBe('sk_oidc.a.b');

    const [, [exchangeUrl, exchangeInit]] = vi.mocked(fetch).mock.calls;
    expect(String(exchangeUrl)).toBe(
      'https://app.cloud.redocly.com/api/orgs/org_01h1s5z6vf2mm1mz3hevnn9va7/projects/prj_01hh1t9sa6gwfv5naz04gr7ehm/oidc-credentials'
    );
    expect(exchangeInit?.body).toBe(JSON.stringify({ idToken: 'github-jwt' }));
  });

  it('requests the GitHub token for the origin of the platform URL', async () => {
    mockGitHubAndExchange('sk_oidc.a.b');

    await exchangeGitHubActionsToken({
      ...target,
      platformUrl: 'https://app.cloud.eu.redocly.com/',
    });

    const [[tokenUrl]] = vi.mocked(fetch).mock.calls;
    expect(new URL(String(tokenUrl)).searchParams.get('audience')).toBe(
      'https://app.cloud.eu.redocly.com'
    );
  });

  it('fails when the GitHub token request is refused', async () => {
    vi.mocked(fetch).mockResolvedValue(
      new Response('', { status: 403, statusText: 'Forbidden' }) as never
    );

    await expect(exchangeGitHubActionsToken(target)).rejects.toThrow(
      'Failed to get the GitHub OIDC token. Forbidden.'
    );
  });

  it('names the step that failed when the GitHub token response is not JSON', async () => {
    vi.mocked(fetch).mockResolvedValue(new Response('<html>proxy</html>') as never);

    await expect(exchangeGitHubActionsToken(target)).rejects.toThrow(
      /^Failed to get the GitHub OIDC token\. /
    );
  });

  it.each(['ACTIONS_ID_TOKEN_REQUEST_URL', 'ACTIONS_ID_TOKEN_REQUEST_TOKEN'])(
    'is undefined without a request when %s is not set',
    async (variable) => {
      vi.stubEnv(variable, '');

      await expect(exchangeGitHubActionsToken(target)).resolves.toBeUndefined();
      expect(fetch).not.toHaveBeenCalled();
    }
  );
});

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

describe('exchangeGitHubActionsToken()', () => {
  beforeEach(() => {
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

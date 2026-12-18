import { fetch } from 'undici';
import type * as undici from 'undici';

import type { PublishResponse } from '../api/types.js';
import { waitForPublish } from '../publish.js';

vi.mock('undici', async (importOriginal) => ({
  ...(await importOriginal<typeof undici>()),
  fetch: vi.fn(),
}));

const TEN_MINUTES_MS = 10 * 60 * 1000;
const building = {
  id: 'pub_1',
  target: 'production',
  status: 'building',
  hasChanges: true,
  commitSha: 'c'.repeat(40),
  siteUrl: 'https://acme-docs.redocly.app',
  buildUrl: null,
} as PublishResponse;

describe('waitForPublish', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('stops at the timeout when Retry-After is longer than the time that is left', async () => {
    vi.mocked(fetch).mockResolvedValue({
      ok: false,
      status: 503,
      headers: new Headers({ 'retry-after': '3600' }),
      json: async () => ({ title: 'Service Unavailable' }),
    } as any);

    const result = waitForPublish({
      platformUrl: 'https://app.cloud.redocly.com',
      organization: 'org_1',
      project: 'prj_1',
      apiKey: 'sk_1',
      publish: building,
    });
    await vi.advanceTimersByTimeAsync(TEN_MINUTES_MS);

    await expect(Promise.race([result, 'still waiting'])).resolves.toEqual(building);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

import { pause } from '@redocly/openapi-core';

import { createPublish } from '../publish.js';
import fetchWithTimeout from '../utils/fetch-with-timeout.js';

vi.mock('../utils/fetch-with-timeout.js');
vi.mock('@redocly/openapi-core', async () => {
  const actual = await vi.importActual('@redocly/openapi-core');
  return { ...actual, pause: vi.fn() };
});

describe('createPublish()', () => {
  it.each([
    { retryAfter: '3', pauseMs: 3000 },
    { retryAfter: '3600', pauseMs: 10_000 },
  ])(
    'waits $pauseMs ms before it sends the create call again after a 503 with Retry-After: $retryAfter',
    async ({ retryAfter, pauseMs }) => {
      vi.mocked(fetchWithTimeout)
        .mockResolvedValueOnce(
          Response.json(
            { title: 'Service Unavailable' },
            { status: 503, headers: { 'retry-after': retryAfter } }
          )
        )
        .mockResolvedValueOnce(Response.json({ id: 'pub_1' }));

      await expect(
        createPublish({
          platformUrl: 'https://app.cloud.redocly.com',
          apiKey: 'sk_1',
          organization: 'org_1',
          project: 'prj_1',
          files: [{ path: 'index.md', read: () => Buffer.from('# Cafe\n') }],
        })
      ).resolves.toEqual({ id: 'pub_1' });
      expect(pause).toHaveBeenCalledExactlyOnceWith(pauseMs);
    }
  );
});

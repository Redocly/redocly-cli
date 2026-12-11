import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { HarTrafficParser } from '../har.js';

describe('HarTrafficParser', () => {
  let directory: string;

  beforeEach(() => {
    directory = mkdtempSync(join(tmpdir(), 'drift-har-'));
  });

  afterEach(() => {
    rmSync(directory, { recursive: true, force: true });
  });

  async function parseRequestBody(postData: unknown): Promise<string | undefined> {
    const filePath = join(directory, 'traffic.har');
    writeFileSync(
      filePath,
      JSON.stringify({
        log: {
          entries: [
            {
              request: { method: 'POST', url: 'https://example.com/upload', postData },
              response: { status: 200 },
            },
          ],
        },
      })
    );

    for await (const exchange of new HarTrafficParser().parse(filePath)) {
      return exchange.request.bodyText;
    }
    return undefined;
  }

  it.each([
    ['multipart/form-data', 'anchor=centered&file='],
    ['application/x-www-form-urlencoded', 'anchor=centered&file='],
    ['application/json', undefined],
  ])('reads %s params as a request body', async (mimeType, bodyText) => {
    expect(
      await parseRequestBody({
        mimeType,
        params: [
          { name: 'anchor', value: 'centered' },
          { name: 'file', fileName: 'image.png', contentType: 'image/png' },
        ],
      })
    ).toBe(bodyText);
  });
});

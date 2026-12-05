import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { getFileBody } from '../../../commands/respect/request-file-loader.js';

describe('getFileBody', () => {
  const directory = mkdtempSync(join(tmpdir(), 'respect-file-'));

  afterAll(() => {
    rmSync(directory, { recursive: true, force: true });
  });

  it.each([
    ['image.png', 'image/png'],
    ['photo.JPG', 'image/jpeg'],
    ['report.pdf', 'application/pdf'],
    ['data.unknownextension', ''],
  ])('types %s as %j', async (name, type) => {
    const filePath = join(directory, name);
    writeFileSync(filePath, 'content');

    const file = await getFileBody(filePath);

    expect(file.name).toBe(name);
    expect(file.type).toBe(type);
  });

  it('refuses a file that does not exist', async () => {
    await expect(getFileBody(join(directory, 'missing.png'))).rejects.toThrow(
      `File ${join(directory, 'missing.png')} doesn't exist or isn't readable.`
    );
  });
});

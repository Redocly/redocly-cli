import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { FileCredentialsStore } from '../credentials-store.js';

describe('FileCredentialsStore', () => {
  let tempDir: string;
  let store: FileCredentialsStore;

  beforeEach(() => {
    tempDir = mkdtempSync(path.join(tmpdir(), 'credentials-store-'));
    store = new FileCredentialsStore(path.join(tempDir, '.redocly', 'credentials'));
  });

  afterEach(() => {
    rmSync(tempDir, { recursive: true, force: true });
  });

  it('reads a missing credentials file as no credentials', async () => {
    await expect(store.read()).resolves.toBeNull();
  });

  it('writes, reads, and deletes the credentials', async () => {
    await store.write('encrypted');
    await expect(store.read()).resolves.toBe('encrypted');

    await store.delete();
    await expect(store.read()).resolves.toBeNull();
  });

  it('runs one locked task at a time', async () => {
    const events: string[] = [];
    const task = (name: string) => async () => {
      events.push(`${name} start`);
      await new Promise((resolve) => setTimeout(resolve, 50));
      events.push(`${name} end`);
    };

    await Promise.all([store.withLock(task('first')), store.withLock(task('second'))]);

    expect(events).toEqual(['first start', 'first end', 'second start', 'second end']);
  });

  it('takes over a lock that a process left behind', async () => {
    const lockPath = `${store.filePath}.lock`;
    mkdirSync(path.dirname(lockPath), { recursive: true });
    writeFileSync(lockPath, '12345');
    const anHourAgo = new Date(Date.now() - 60 * 60 * 1000);
    utimesSync(lockPath, anHourAgo, anHourAgo);

    await expect(store.withLock(async () => 'done')).resolves.toBe('done');
  });
});

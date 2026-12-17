import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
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
    vi.restoreAllMocks();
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

  it('removes its own lock when the task ends', async () => {
    await store.withLock(async () => {});

    expect(existsSync(`${store.filePath}.lock`)).toBe(false);
  });

  it('keeps a lock that another process took over during the task', async () => {
    const lockPath = `${store.filePath}.lock`;

    await store.withLock(async () => {
      writeFileSync(lockPath, 'another-process');
    });

    expect(readFileSync(lockPath, 'utf8')).toBe('another-process');
  });

  it('runs the task without the lock after waiting for a lock with a future time', async () => {
    const lockPath = `${store.filePath}.lock`;
    mkdirSync(path.dirname(lockPath), { recursive: true });
    writeFileSync(lockPath, 'another-process');
    const inAnHour = new Date(Date.now() + 60 * 60 * 1000);
    utimesSync(lockPath, inAnHour, inAnHour);
    vi.spyOn(performance, 'now').mockReturnValueOnce(0).mockReturnValue(Number.MAX_SAFE_INTEGER);

    await expect(store.withLock(async () => 'done')).resolves.toBe('done');
    expect(readFileSync(lockPath, 'utf8')).toBe('another-process');
  });

  // A read-only folder does not stop root (or Windows) from removing the lock, so skip there.
  describe.skipIf(process.platform === 'win32' || process.getuid?.() === 0)(
    'in a read-only folder',
    () => {
      it('runs the task without the lock when a stale lock cannot be removed', async () => {
        const lockPath = `${store.filePath}.lock`;
        mkdirSync(path.dirname(lockPath), { recursive: true });
        writeFileSync(lockPath, '12345');
        const anHourAgo = new Date(Date.now() - 60 * 60 * 1000);
        utimesSync(lockPath, anHourAgo, anHourAgo);
        chmodSync(path.dirname(lockPath), 0o555);
        const result = store
          .withLock(async () => 'done')
          .finally(() => {
            chmodSync(path.dirname(lockPath), 0o755);
          });

        await expect(result).resolves.toBe('done');
      });
    }
  );
});

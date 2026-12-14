import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

// A lock older than this belongs to a process that ended without releasing it.
const STALE_LOCK_MS = 30_000;
const LOCK_RETRY_MS = 100;

// Keeps the encrypted credentials string of `RedoclyOAuthClient`.
export interface CredentialsStore {
  // Resolves to `null` when no credentials are stored.
  read(): Promise<string | null>;
  write(credentials: string): Promise<void>;
  delete(): Promise<void>;
  // Runs `task` while no other process runs a task on the same credentials.
  withLock?<T>(task: () => Promise<T>): Promise<T>;
}

export class FileCredentialsStore implements CredentialsStore {
  constructor(public readonly filePath: string) {}

  public async read(): Promise<string | null> {
    try {
      return readFileSync(this.filePath, 'utf8');
    } catch (error) {
      if (error.code === 'ENOENT') {
        return null;
      }

      throw error;
    }
  }

  public async write(credentials: string): Promise<void> {
    mkdirSync(path.dirname(this.filePath), { recursive: true });
    writeFileSync(this.filePath, credentials, 'utf8');
  }

  public async delete(): Promise<void> {
    rmSync(this.filePath, { force: true });
  }

  public async withLock<T>(task: () => Promise<T>): Promise<T> {
    const lockPath = `${this.filePath}.lock`;
    let lockState: LockState;

    while ((lockState = tryCreateLock(lockPath)) === 'busy') {
      await sleep(LOCK_RETRY_MS);
    }

    try {
      return await task();
    } finally {
      if (lockState === 'locked') {
        rmSync(lockPath, { force: true });
      }
    }
  }
}

// `unavailable` when the folder cannot hold the lock file, for example when it is read-only.
type LockState = 'locked' | 'busy' | 'unavailable';

function tryCreateLock(lockPath: string): LockState {
  try {
    mkdirSync(path.dirname(lockPath), { recursive: true });
    writeFileSync(lockPath, String(process.pid), { flag: 'wx' });
    return 'locked';
  } catch (error) {
    if (error.code !== 'EEXIST') {
      return 'unavailable';
    }

    const lockedAt = statSync(lockPath, { throwIfNoEntry: false })?.mtimeMs ?? Date.now();
    if (Date.now() - lockedAt > STALE_LOCK_MS) {
      rmSync(lockPath, { force: true });
    }

    return 'busy';
  }
}

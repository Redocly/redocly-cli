import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

// A lock older than this belongs to a process that ended without releasing it.
// It is also the longest a task waits for the lock before it runs without it.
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
      if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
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
    const owner = randomUUID();
    const giveUpAt = performance.now() + STALE_LOCK_MS;
    let lockState: LockState;

    // After the wait the task runs without the lock, for example when the lock has a future time.
    while (
      (lockState = tryCreateLock(lockPath, owner)) === 'busy' &&
      performance.now() < giveUpAt
    ) {
      await sleep(LOCK_RETRY_MS);
    }

    try {
      return await task();
    } finally {
      if (lockState === 'locked') {
        removeLockOf(lockPath, owner);
      }
    }
  }
}

// `unavailable` when the folder cannot hold the lock file, for example when it is read-only.
type LockState = 'locked' | 'busy' | 'unavailable';

function tryCreateLock(lockPath: string, owner: string): LockState {
  try {
    mkdirSync(path.dirname(lockPath), { recursive: true });
    writeFileSync(lockPath, owner, { flag: 'wx' });
    return 'locked';
  } catch (error) {
    const lockExists = error instanceof Error && 'code' in error && error.code === 'EEXIST';
    if (!lockExists) {
      return 'unavailable';
    }
  }

  try {
    const staleOwner = readLockOwner(lockPath);
    const lockedAt = statSync(lockPath, { throwIfNoEntry: false })?.mtimeMs ?? Date.now();
    if (staleOwner !== null && Date.now() - lockedAt > STALE_LOCK_MS) {
      removeLockOf(lockPath, staleOwner);
    }

    return 'busy';
  } catch {
    // A stale lock that cannot be removed, for example in a read-only folder.
    return 'unavailable';
  }
}

// Removes the lock only while `owner` holds it, so a lock taken over by another process stays.
function removeLockOf(lockPath: string, owner: string): void {
  if (readLockOwner(lockPath) === owner) {
    rmSync(lockPath, { force: true });
  }
}

// `null` when the lock is gone or cannot be read.
function readLockOwner(lockPath: string): string | null {
  try {
    return readFileSync(lockPath, 'utf8');
  } catch {
    return null;
  }
}

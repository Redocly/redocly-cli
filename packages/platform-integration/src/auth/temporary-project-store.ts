import { isAbsoluteUrl, isPlainObject } from '@redocly/openapi-core';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

import type { TemporaryProjectResponse } from '../api/types.js';
import { REDOCLY_HOME_FOLDER } from '../utils/constants.js';

export type TemporaryProject = Pick<
  TemporaryProjectResponse,
  'organizationId' | 'projectId' | 'apiKey' | 'claimUrl' | 'expiresAt'
>;

// The temporary project of the last anonymous publish of `inputPath`, a path or a URL, also an
// expired or claimed one.
export function readTemporaryProject(
  inputPath: string,
  platformUrl: string
): TemporaryProject | undefined {
  const file = storeFileOf(inputPath, platformUrl);
  if (!existsSync(file)) {
    return undefined;
  }
  try {
    const project: unknown = JSON.parse(readFileSync(file, 'utf8'));
    return isTemporaryProject(project) ? project : undefined;
  } catch {
    return undefined;
  }
}

export function saveTemporaryProject(
  project: TemporaryProject,
  inputPath: string,
  platformUrl: string
): void {
  const file = storeFileOf(inputPath, platformUrl);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(project, null, 2)}\n`, { mode: 0o600 });
}

// Outside the published folder, because the file has a secret.
function storeFileOf(inputPath: string, platformUrl: string): string {
  const canonicalPath =
    isAbsoluteUrl(inputPath) || !existsSync(inputPath) ? inputPath : realpathSync.native(inputPath);
  const key = createHash('sha256').update(`${platformUrl}\n${canonicalPath}`).digest('hex');
  return path.join(homedir(), REDOCLY_HOME_FOLDER, 'temporary-projects', `${key}.json`);
}

function isTemporaryProject(value: unknown): value is TemporaryProject {
  return (
    isPlainObject(value) &&
    [value.organizationId, value.projectId, value.apiKey, value.claimUrl, value.expiresAt].every(
      (field) => typeof field === 'string'
    )
  );
}

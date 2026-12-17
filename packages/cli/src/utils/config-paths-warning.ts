import { isAbsoluteUrl, isPlainObject, logger, type Config } from '@redocly/openapi-core';
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { REDOCLY_HOME_FOLDER } from './constants.js';

// FIXME: remove this warning and its call in `loadAndCheckConfig` a few releases after it ships.

// the configs that had the warning, one path per line: each config has it once
const SHOWN_CONFIG_PATHS_WARNING_FILE = join(
  homedir(),
  REDOCLY_HOME_FOLDER,
  'config-paths-warning'
);

export function warnOnceAboutConfigPaths(config: Config) {
  if (!config.document || !hasRefToAnotherFolder(config)) {
    return;
  }
  const configFile = config.document.source.absoluteRef;
  try {
    if (readFileSync(SHOWN_CONFIG_PATHS_WARNING_FILE, 'utf-8').split('\n').includes(configFile)) {
      return;
    }
  } catch {
    // no config had the warning yet
  }
  try {
    mkdirSync(dirname(SHOWN_CONFIG_PATHS_WARNING_FILE), { recursive: true });
    appendFileSync(SHOWN_CONFIG_PATHS_WARNING_FILE, `${configFile}\n`);
  } catch {
    // without the record, the warning shows on every run
  }
  logger.warn(
    '[WARNING] Paths in a config file included with $ref are now resolved from the folder of that file, not from the folder of the root config file.\n' +
      'Your config has a $ref to a file in another folder: check the paths in that file.\n' +
      'Learn more: https://redocly.com/docs/cli/configuration#split-up-the-configuration-file\n\n'
  );
}

// a file listed in `extends` is not a `$ref`: its paths are read as before
function hasRefToAnotherFolder({ document, resolvedRefMap }: Config): boolean {
  if (!document || !resolvedRefMap) {
    return false;
  }
  const rootDir = dirname(document.source.absoluteRef);
  const collectRefs = (value: unknown): string[] => {
    if (Array.isArray(value)) {
      return value.flatMap(collectRefs);
    }
    if (!isPlainObject(value)) {
      return [];
    }
    const nested = Object.values(value).flatMap(collectRefs);
    return typeof value.$ref === 'string' ? [value.$ref, ...nested] : nested;
  };
  const documents = [document, ...[...resolvedRefMap.values()].map((ref) => ref.document)];
  return documents.some((configDocument) => {
    const file = configDocument?.source.absoluteRef;
    if (!file || isAbsoluteUrl(file)) {
      return false;
    }
    return collectRefs(configDocument.parsed).some((ref) => {
      const [refFile] = ref.split('#');
      const target = refFile.startsWith('file://') ? fileURLToPath(refFile) : refFile;
      return (
        target && !isAbsoluteUrl(target) && dirname(resolve(dirname(file), target)) !== rootDir
      );
    });
  });
}

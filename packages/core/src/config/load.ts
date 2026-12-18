import * as fs from 'node:fs';
import * as path from 'node:path';

import { isBrowser } from '../env.js';
import { logger } from '../logger.js';
import { isAbsoluteUrl, getDir, resolvePath } from '../ref-utils.js';
import {
  BaseResolver,
  makeDocumentFromString,
  type Document,
  type ResolvedRefMap,
} from '../resolve.js';
import { findNameInOtherLetterCase } from '../utils/path-casing.js';
import { resolveConfig } from './config-resolvers.js';
import { Config } from './config.js';
import { CONFIG_FILE_NAME, IGNORE_FILE } from './constants.js';
import type { RawUniversalConfig, IgnoreConfig, Plugin } from './types.js';

type IgnoreFileContent = Record<string, Record<string, string[]>>;

// A file in another letter case is found only on some operating systems, so it is not used on any of them.
function warnAboutNameInOtherLetterCase(filePath: string): boolean {
  const nameOnDisk = findNameInOtherLetterCase(filePath);
  if (nameOnDisk === undefined) return false;
  logger.warn(`Found ${nameOnDisk}. Rename it to ${path.basename(filePath)} to use it.\n`);
  return true;
}

function resolveIgnore(content: IgnoreFileContent, dir: string): IgnoreConfig {
  const ignore: IgnoreConfig = Object.create(null);

  for (const fileName of Object.keys(content)) {
    const fileIgnore = content[fileName];

    const resolvedFileName = isAbsoluteUrl(fileName) ? fileName : resolvePath(dir, fileName);

    ignore[resolvedFileName] = Object.create(null);

    for (const ruleId of Object.keys(fileIgnore)) {
      ignore[resolvedFileName][ruleId] = new Set(fileIgnore[ruleId]);
    }
  }

  return ignore;
}

export async function loadIgnoreConfig(
  configPath: string | undefined,
  resolver: BaseResolver
): Promise<IgnoreConfig> {
  const configDir = configPath ? getDir(configPath) : isBrowser ? '' : process.cwd();
  const ignorePath = configDir ? resolvePath(configDir, IGNORE_FILE) : IGNORE_FILE;

  if (
    fs?.existsSync &&
    !isAbsoluteUrl(ignorePath) &&
    (warnAboutNameInOtherLetterCase(ignorePath) || !fs.existsSync(ignorePath))
  ) {
    return {};
  }

  const ignoreDocument = await resolver.resolveDocument<IgnoreFileContent>(null, ignorePath, true);

  if (ignoreDocument instanceof Error || !ignoreDocument.parsed) {
    return {};
  }

  return resolveIgnore(ignoreDocument.parsed || {}, configDir);
}

export async function loadConfig(
  options: {
    configPath?: string;
    customExtends?: string[];
    externalRefResolver?: BaseResolver;
    skipPluginEval?: boolean;
    /** Ready plugin objects to add next to the built-in plugin, for example extra presets. */
    plugins?: Plugin[];
  } = {}
): Promise<Config> {
  const {
    configPath = findConfig(),
    customExtends,
    externalRefResolver,
    skipPluginEval,
    plugins: extraPlugins,
  } = options;

  const resolver = externalRefResolver ?? new BaseResolver();

  const rawConfigDocument = configPath
    ? await resolver.resolveDocument<RawUniversalConfig>(null, configPath, true)
    : undefined;

  if (rawConfigDocument instanceof Error) {
    throw rawConfigDocument;
  }

  const { resolvedConfig, resolvedRefMap, plugins, filesWithRewrittenPaths } = await resolveConfig({
    rawConfigDocument: rawConfigDocument ? cloneConfigDocument(rawConfigDocument) : undefined,
    customExtends,
    configPath,
    externalRefResolver,
    skipPluginEval,
    plugins: extraPlugins,
  });

  const ignore = await loadIgnoreConfig(configPath, resolver);

  const config = new Config(resolvedConfig, {
    configPath,
    document: rawConfigDocument,
    resolvedRefMap: resolvedRefMap,
    filesWithRewrittenPaths,
    plugins,
    ignore,
  });

  return config;
}

export function findConfig(dir?: string): string | undefined {
  if (!fs?.existsSync) return;
  const configPath = dir ? path.resolve(dir, CONFIG_FILE_NAME) : CONFIG_FILE_NAME;
  if (warnAboutNameInOtherLetterCase(configPath)) return;
  return fs.existsSync(configPath) ? configPath : undefined;
}

type CreateConfigOptions = {
  configPath?: string;
  externalRefResolver?: BaseResolver;
  resolvedRefMap?: ResolvedRefMap;
  ignore?: IgnoreConfig;
  /** Ready plugin objects to add next to the built-in plugin, for example extra presets. */
  plugins?: Plugin[];
};

export async function createConfig(
  config?: string | RawUniversalConfig,
  { configPath, externalRefResolver, ignore, plugins: extraPlugins }: CreateConfigOptions = {}
): Promise<Config> {
  const rawConfigSource = typeof config === 'string' ? config : '';
  const rawConfigDocument = makeDocumentFromString<RawUniversalConfig>(
    rawConfigSource,
    configPath ?? ''
  );

  if (typeof config !== 'string' && config) {
    rawConfigDocument.parsed = config;
  }

  const { resolvedConfig, resolvedRefMap, plugins, filesWithRewrittenPaths } = await resolveConfig({
    rawConfigDocument: cloneConfigDocument(rawConfigDocument),
    configPath,
    externalRefResolver,
    plugins: extraPlugins,
  });

  return new Config(resolvedConfig, {
    configPath,
    document: rawConfigDocument,
    resolvedRefMap,
    filesWithRewrittenPaths,
    plugins,
    ignore,
  });
}

function cloneConfigDocument(document: Document<RawUniversalConfig>) {
  if (!document.parsed) {
    return document;
  }
  const { plugins, resolve, ...rest } = document.parsed;
  const cloned = {
    ...structuredClone(rest),
    plugins: plugins?.slice(),
    ...(resolve && { resolve: { ...resolve } }),
  };
  return {
    ...document,
    parsed: cloned,
  };
}

import {
  AbortFlowError,
  formatProblems,
  getTotals,
  HandledError,
  isAbsoluteUrl,
  isPlainObject,
  lintConfig,
  loadConfig,
  logger,
  pluralize,
  type Config,
  type Exact,
  type Plugin,
} from '@redocly/openapi-core';
import { green } from 'colorette';
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Arguments } from 'yargs';

import type { CommandArgv, Totals } from '../types.js';
import { REDOCLY_HOME_FOLDER } from '../utils/constants.js';
import { getCommandNameFromArgs } from '../utils/get-command-name-from-args.js';

// Every command loads and checks the config before its handler, so the `check-config` command itself has no handler.
export async function loadAndCheckConfig(
  argv: Exact<CommandArgv>,
  version: string,
  plugins?: Plugin[]
): Promise<Config> {
  let config: Config;
  try {
    config = await loadConfig({
      configPath: argv.config,
      customExtends: argv.extends,
      plugins,
    });
  } catch (error) {
    throw new HandledError(`Failed to load the configuration file:\n\n  - ${error.message}`);
  }

  warnOnceAboutConfigPaths(config);

  if (argv['lint-config'] === 'off' || config.document === undefined) {
    return config;
  }

  const problems = await lintConfig({
    config,
    severity: argv['lint-config'] || 'warn',
  });

  const totals = getTotals(problems);

  // Config problems go to stderr in one fixed format, so the `--format` output of the command stays intact.
  formatProblems(problems, {
    maxProblems: argv['max-problems'],
    totals,
    version,
    command: 'check-config',
  });

  printConfigLintTotals(totals, getCommandNameFromArgs(argv as Arguments));

  if (totals.errors > 0) {
    throw new AbortFlowError('Config check failed.');
  }

  return config;
}

// the configs that had the warning, one path per line: each config has it once
const SHOWN_CONFIG_PATHS_WARNING_FILE = join(
  homedir(),
  REDOCLY_HOME_FOLDER,
  'config-paths-warning'
);

function warnOnceAboutConfigPaths(config: Config) {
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

export function printConfigLintTotals(totals: Totals, command?: string | number): void {
  if (totals.errors > 0) {
    logger.error(`❌ Your config has ${totals.errors} ${pluralize('error', totals.errors)}.\n`);
  } else if (totals.warnings > 0) {
    logger.warn(
      `⚠️ Your config has ${totals.warnings} ${pluralize('warning', totals.warnings)}.\n`
    );
  } else if (command === 'check-config') {
    logger.info(green('✅  Your config is valid.\n'));
  }
}

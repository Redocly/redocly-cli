import { BUILTIN_GENERATOR_NAMES } from '@redocly/client-generator';
import {
  HandledError,
  isAbsoluteUrl,
  isPlainObject,
  isString,
  type Config,
} from '@redocly/openapi-core';
import { statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, extname, resolve as resolvePath } from 'node:path';

import type { Entrypoint } from '../../types.js';
import { getConfigDirectory, getFallbackApisOrExit } from '../../utils/miscellaneous.js';
import type { ClientConfig, ClientTarget, GenerateClientCommandArgv } from './types.js';

/** The APIs that the run generates a client for, each with its output path and its options. */
export async function resolveTargets(
  argv: GenerateClientCommandArgv,
  config: Config
): Promise<ClientTarget[]> {
  const entrypoints = await selectEntrypoints(argv, config);
  const flags = readFlags(argv);

  const targets = entrypoints.map((entrypoint): ClientTarget => {
    const { path, alias } = entrypoint;
    const apiConfig = config.forAlias(alias);
    return {
      name: alias ?? fileNameWithoutExtension(path),
      api: path,
      config: apiConfig,
      outputPath: resolveOutputPath(entrypoint, argv, apiConfig),
      options: resolveClientConfig(apiConfig, flags),
    };
  });

  targets.forEach(validateTarget);

  const outputPaths = targets.map(({ outputPath }) => outputPath);
  const sharedOutputPath = outputPaths.find(
    (outputPath, index) => outputPaths.indexOf(outputPath) !== index
  );

  if (sharedOutputPath !== undefined) {
    throw new HandledError(
      `\n❌  Two APIs write to the same path: ${sharedOutputPath}.\n   Give each api a distinct \`clientOutput\`.\n`
    );
  }

  return targets;
}

async function selectEntrypoints(
  argv: GenerateClientCommandArgv,
  config: Config
): Promise<Entrypoint[]> {
  if (argv.api !== undefined) {
    return getFallbackApisOrExit([argv.api], config);
  }

  if (argv.output !== undefined) {
    throw new HandledError(
      `\n❌  --output can't target multiple APIs. Set \`clientOutput\` under each api in redocly.yaml, or pass a single <api>.\n`
    );
  }

  // Without an `<api>`, the command takes the APIs that ask for a client in redocly.yaml.
  const apis = config.resolvedConfig.apis ?? {};
  const names = Object.keys(apis).filter(
    (name) => isPlainObject(apis[name].client) || apis[name].clientOutput !== undefined
  );

  // With an empty list, `getFallbackApisOrExit` takes every API of the configuration.
  if (names.length === 0) {
    throw new HandledError(
      `\n❌  No API to generate. Add a \`client\` block or \`clientOutput\` under an \`apis:\` entry, or pass <api> (a file/URL or an \`apis:\` alias).\n`
    );
  }

  return getFallbackApisOrExit(names, config);
}

function resolveOutputPath(
  { path, alias }: Entrypoint,
  argv: GenerateClientCommandArgv,
  apiConfig: Config
): string {
  if (argv.output !== undefined) {
    return resolvePath(argv.output);
  }
  // A description that is passed as a file path does not get the `clientOutput` or the name of
  // the API whose `root` it is.
  const isSelectedByName = alias !== undefined && (argv.api === undefined || argv.api === alias);
  if (!isSelectedByName) {
    return resolvePath(
      getConfigDirectory(apiConfig),
      defaultOutput(fileNameWithoutExtension(path))
    );
  }
  const { clientOutput } = apiConfig.resolvedConfig;
  // The configuration linter warns about a `clientOutput` that is not a string.
  const output = isString(clientOutput) ? clientOutput : defaultOutput(alias);
  return resolvePath(getConfigDirectory(apiConfig), output);
}

function defaultOutput(name: string): string {
  return `${name.replace(/[\\/]/g, '_')}.client.ts`;
}

function fileNameWithoutExtension(path: string): string {
  return basename(path, extname(path));
}

function validateTarget({ outputPath, options: { serverUrl } }: ClientTarget): void {
  if (!outputPath.endsWith('.ts')) {
    throw new HandledError(
      `\n❌  output must be a path that ends in .ts.\n   The python, go, php, and java generators write a file with their own extension beside it.\n   Got: ${outputPath}\n`
    );
  }
  if (serverUrl !== undefined && !isServerUrl(serverUrl)) {
    throw new HandledError(
      `\n❌  serverUrl must be an absolute URL (https://api.example.com) or a root-relative path (/v1) — set via --server-url or the \`client\` block in redocly.yaml.\n   Got: ${serverUrl}\n`
    );
  }
}

/** The base of every request of the client: an http(s) URL, or a path from the root, as `/v1`. */
function isServerUrl(value: string): boolean {
  if (value.startsWith('/')) {
    return !value.startsWith('//');
  }
  return URL.canParse(value) && ['http:', 'https:'].includes(new URL(value).protocol);
}

type ClientBlock = ClientConfig & {
  /** The path of the composed CLI entry. Only the top-level block sets it. */
  cliOutput?: string;
};

/** The options of the API that `apiConfig` belongs to: its `client` block with the flags over it. */
function resolveClientConfig(apiConfig: Config, flags: ClientConfig): ClientConfig {
  // `cliOutput` belongs to the run, not to one API.
  const { cliOutput: _cliOutput, ...block } = readClientBlock(apiConfig);
  return { ...withAbsolutePaths(block, getConfigDirectory(apiConfig)), ...flags };
}

/** The options that the flags of the command set. */
function readFlags(argv: GenerateClientCommandArgv): ClientConfig {
  const flags: ClientConfig = {
    serverUrl: argv['server-url'],
    outputMode: argv['output-mode'],
    runtime: argv.runtime,
    importExt: argv['import-ext'],
    goPackage: argv['go-package'],
    argsStyle: argv['args-style'],
    errorMode: argv['error-mode'],
    dateType: argv['date-type'],
    mockData: argv['mock-data'],
    mockSeed: argv['mock-seed'],
    docs: argv.docs,
    generators: argv.generator,
    setup: argv.setup,
  };
  // A flag that was not passed gets no key, so it does not replace the value of the `client` block.
  const passedFlags: ClientConfig = Object.fromEntries(
    Object.entries(flags).filter(([, value]) => value !== undefined)
  );
  return withAbsolutePaths(passedFlags, process.cwd());
}

/** The absolute path of the composed CLI entry, when the top-level `client` block sets one. */
export function readCliOutput(config: Config): string | undefined {
  const { cliOutput } = readClientBlock(config);
  return cliOutput === undefined ? undefined : resolvePath(getConfigDirectory(config), cliOutput);
}

/** The type checks of the keys that the command reads itself. */
const hasExpectedType = new Map<string, (value: unknown) => boolean>([
  ['setup', isString],
  ['cliOutput', isString],
  ['serverUrl', isString],
  ['generators', (value) => Array.isArray(value) && value.every(isString)],
]);

function readClientBlock(config: Config): ClientBlock {
  const { client } = config.resolvedConfig;
  // The configuration linter reports a block of another shape, and the command reads it as empty.
  if (!isPlainObject(client)) return {};
  // The linter only warns about a value of the wrong type, and a YAML key without a value is
  // `null`. The command reads both as a key that is not set.
  const setKeys = Object.entries(client).filter(
    ([key, value]) => value !== null && (hasExpectedType.get(key)?.(value) ?? true)
  );
  // Core types the block as a record, and its `Client` node type describes these keys.
  return Object.fromEntries(setKeys) as ClientBlock;
}

/**
 * A path is relative to the place it is written in: the folder of redocly.yaml for a `client`
 * block, and the working directory for a flag.
 */
function withAbsolutePaths(client: ClientConfig, baseDir: string): ClientConfig {
  const resolved = { ...client };
  if (client.setup !== undefined) {
    if (isAbsoluteUrl(client.setup)) {
      throw new HandledError(
        `\n❌  \`client.setup\` must be a local file path — remote setup modules are not supported.\n   Got: ${client.setup}\n`
      );
    }
    resolved.setup = resolvePath(baseDir, client.setup);
  }
  if (client.generators !== undefined) {
    resolved.generators = client.generators.map((entry) => resolveGenerator(entry, baseDir));
  }
  return resolved;
}

/**
 * The name of a built-in generator, or the absolute path of the module of a custom one.
 * The module is found as a plugin of redocly.yaml is: a file, then a package of the project, then
 * a package that is installed beside the CLI.
 */
function resolveGenerator(entry: string, baseDir: string): string {
  if (BUILTIN_GENERATOR_NAMES.includes(entry)) {
    return entry;
  }
  if (entry === 'sdk') {
    throw new HandledError(
      `\n❌  The "sdk" generator is now named "typescript". Update the \`generators\` list or the --generator flag.\n`
    );
  }
  const filePath = resolvePath(baseDir, entry);
  if (statSync(filePath, { throwIfNoEntry: false })?.isFile()) {
    return filePath;
  }
  try {
    return createRequire(import.meta.url).resolve(entry, {
      paths: [baseDir, import.meta.dirname],
    });
  } catch {
    throw new HandledError(
      `\n❌  Generator "${entry}" not found.\n   Use the name of a built-in generator, the path of a module, or the name of an installed package.\n`
    );
  }
}

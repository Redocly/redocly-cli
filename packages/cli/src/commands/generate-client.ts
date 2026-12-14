import type {
  GenerateClientConfig,
  GenerateClientFinding,
  GenerateClientResult,
  generateClient as generateClientFunction,
  mergeConfig as mergeConfigFunction,
} from '@redocly/client-generator';
import { HandledError, isPlainObject, logger, pluralize } from '@redocly/openapi-core';
import { blue, gray, yellow } from 'colorette';
import { readFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import {
  basename,
  dirname,
  extname,
  isAbsolute,
  relative,
  resolve as resolvePath,
} from 'node:path';

import {
  BUILTIN_GENERATOR_NAMES,
  categorizeGenerateClientError,
  collectToolkitImports,
  generateClientTelemetry,
  parseEjectedProvenance,
} from '../utils/client-generator-telemetry.js';
import { getFallbackApisOrExit } from '../utils/miscellaneous.js';
import { type CommandArgs } from '../wrapper.js';

export type GenerateClientCommandArgv = {
  api?: string;
  output?: string;
  config?: string;
  'server-url'?: string;
  'output-mode'?: 'single' | 'split';
  runtime?: 'inline' | 'module';
  'import-ext'?: 'js' | 'ts';
  'go-package'?: string;
  'args-style'?: 'flat' | 'grouped';
  'error-mode'?: 'throw' | 'result';
  'date-type'?: 'string' | 'Date';
  'mock-data'?: 'static' | 'faker';
  'mock-seed'?: number;
  docs?: boolean;
  generator?: string[];
  setup?: string;
  report?: string;
};

/** The `--report` file: what each API of a successful run produced, for tools that act on a generation. */
type GenerationReport = {
  apis: Array<{
    name: string;
    operations: GenerateClientResult['operations'];
    findings: GenerateClientFinding[];
  }>;
};

// Two+ letter scheme, so Windows drive paths (`C:\...`) don't match.
const URL_SCHEME = /^[a-z][a-z0-9+.-]+:/i;

function resolveSetup(client: GenerateClientConfig, configDir: string): GenerateClientConfig {
  const { setup } = client;
  if (typeof setup !== 'string') return client;
  if (URL_SCHEME.test(setup)) {
    throw new HandledError(
      `\n❌  \`client.setup\` must be a local file path — remote setup modules are not supported.\n   Got: ${setup}\n`
    );
  }
  if (!isAbsolute(setup)) {
    return { ...client, setup: resolvePath(configDir, setup) };
  }
  return client;
}

function fileNameFor(name: string): string {
  return `${name.replace(/[\\/]/g, '_')}.client.ts`;
}

function isValidServerUrl(value: string): boolean {
  if (value.startsWith('//')) return false;
  if (value.startsWith('/')) return true;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

type ClientGeneratorToolkit = {
  generateClient: typeof generateClientFunction;
  mergeConfig: typeof mergeConfigFunction;
  helperNames: readonly string[];
};

type GenerationRun = {
  config: CommandArgs<GenerateClientCommandArgv>['config'];
  collectSpecData: CommandArgs<GenerateClientCommandArgv>['collectSpecData'];
  configDir: string;
  cliFlags: GenerateClientConfig;
  apiArgument: string | undefined;
  outputFlag: string | undefined;
  toolkit: ClientGeneratorToolkit;
  /** Every path this run wrote or will write — collision guard across apis and the composed entry. */
  seenOutputs: Set<string>;
  /** Every api that emits a cli module, gathered for the composed entry (client.cliOutput). */
  composable: Array<{ alias: string; cliPath: string }>;
  report: GenerationReport;
};

export async function handleGenerateClient({
  argv,
  config,
  collectSpecData,
}: CommandArgs<GenerateClientCommandArgv>) {
  const { AUTHORING_HELPER_NAMES, generateClient, mergeConfig } =
    await import('@redocly/client-generator');

  const configDir = config.configPath ? dirname(config.configPath) : process.cwd();

  const cliFlags: GenerateClientConfig = {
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
    generators: argv.generator?.map((specifier) =>
      specifier.startsWith('.') ? resolvePath(specifier) : specifier
    ),
    setup:
      argv.setup === undefined
        ? undefined
        : resolveSetup({ setup: argv.setup }, process.cwd()).setup,
  };

  const apis = config.resolvedConfig.apis ?? {};
  const optedIn = Object.keys(apis).filter(
    (name) => isPlainObject(apis[name].client) || apis[name].clientOutput !== undefined
  );
  if (argv.api === undefined) {
    if (argv.output) {
      generateClientTelemetry.generate_client_error_category = 'output-for-many-apis';
      throw new HandledError(
        `\n❌  --output can't target multiple APIs. Set \`clientOutput\` under each api in redocly.yaml, or pass a single <api>.\n`
      );
    }
    if (optedIn.length === 0) {
      generateClientTelemetry.generate_client_error_category = 'no-api';
      throw new HandledError(
        `\n❌  No API to generate. Add a \`client\` block or \`clientOutput\` under an \`apis:\` entry, or pass <api> (a file/URL or an \`apis:\` alias).\n`
      );
    }
  }
  const entrypoints = await getFallbackApisOrExit(
    argv.api === undefined ? optedIn : [argv.api],
    config
  );

  const run: GenerationRun = {
    config,
    collectSpecData,
    configDir,
    cliFlags,
    apiArgument: argv.api,
    outputFlag: argv.output,
    toolkit: { generateClient, mergeConfig, helperNames: AUTHORING_HELPER_NAMES },
    seenOutputs: new Set<string>(),
    composable: [],
    report: { apis: [] },
  };

  const outputPaths = entrypoints.map((entry) => getOutputPath(entry, run));
  const repeatedOutputPath = outputPaths.find(
    (outputPath, index) => outputPaths.indexOf(outputPath) !== index
  );
  if (repeatedOutputPath) {
    generateClientTelemetry.generate_client_error_category = 'output-conflict';
    throw new HandledError(
      `\n❌  Two APIs write to the same path: ${repeatedOutputPath}.\n   Give each api a distinct \`clientOutput\`.\n`
    );
  }

  for (const entry of entrypoints) {
    await generateApiClient(entry, run);
  }

  // Top-level `client.cliOutput` only — a per-api block composes nothing — and only for
  // the run-everything form, where all the modules exist.
  const topLevelClient = (
    isPlainObject(config.resolvedConfig.client) ? config.resolvedConfig.client : {}
  ) as GenerateClientConfig;
  if (
    topLevelClient.cliOutput !== undefined &&
    argv.api === undefined &&
    run.composable.length > 0
  ) {
    await writeComposedCliEntry(topLevelClient.cliOutput, run);
  }

  if (argv.report !== undefined) {
    await writeReport(resolvePath(argv.report), run.report);
  }
}

async function writeReport(reportPath: string, report: GenerationReport): Promise<void> {
  try {
    await mkdir(dirname(reportPath), { recursive: true });
    await writeFile(reportPath, JSON.stringify(report, null, 2) + '\n', 'utf-8');
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new HandledError(`\n❌  Could not write the report to ${reportPath}.\n   ${message}\n`);
  }
}

function getOutputPath(
  { path, alias }: { path: string; alias?: string },
  { config, configDir, apiArgument, outputFlag }: GenerationRun
): string {
  if (outputFlag !== undefined) {
    return resolvePath(outputFlag);
  }
  // A file path does not get the `clientOutput` or the name of the API whose `root` it is.
  const aliasArgument = apiArgument === undefined || apiArgument === alias ? alias : undefined;
  const { clientOutput } = config.forAlias(aliasArgument).resolvedConfig;
  return resolvePath(
    configDir,
    clientOutput ?? fileNameFor(aliasArgument ?? basename(path, extname(path)))
  );
}

async function generateApiClient(
  entry: { path: string; alias?: string },
  run: GenerationRun
): Promise<void> {
  const { config, collectSpecData, configDir, cliFlags, toolkit, seenOutputs, composable, report } =
    run;
  const { path, alias } = entry;
  const name = alias ?? basename(path, extname(path));
  const aliasConfig = config.forAlias(alias);
  const { client } = aliasConfig.resolvedConfig;
  const clientBlock = resolveSetup(
    (isPlainObject(client) ? client : {}) as GenerateClientConfig,
    configDir
  );
  const clientConfig = toolkit.mergeConfig(clientBlock, cliFlags);
  collectGeneratorUsage(clientConfig.generators ?? [], toolkit.helperNames, configDir);

  const outputPath = getOutputPath(entry, run);

  if (!outputPath.endsWith('.ts')) {
    generateClientTelemetry.generate_client_error_category = 'output-extension';
    throw new HandledError(
      `\n❌  output must be a path that ends in .ts.\n   The python, go, php, and java generators write a file with their own extension beside it.\n   Got: ${outputPath}\n`
    );
  }
  // The check before the first write compares only the client files of the apis.
  // A client file can also land on a sibling module (`.zod.ts`, `.cli.ts`, …) of an earlier api.
  if (seenOutputs.has(outputPath)) {
    generateClientTelemetry.generate_client_error_category = 'output-conflict';
    throw new HandledError(
      `\n❌  Two APIs write to the same path: ${outputPath}.\n   Give each api a distinct \`clientOutput\`.\n`
    );
  }
  seenOutputs.add(outputPath);
  if (clientConfig.serverUrl !== undefined && !isValidServerUrl(clientConfig.serverUrl)) {
    generateClientTelemetry.generate_client_error_category = 'server-url';
    throw new HandledError(
      `\n❌  serverUrl must be an absolute URL (https://api.example.com) or a root-relative path (/v1) — set via --server-url or the \`client\` block in redocly.yaml.\n   Got: ${clientConfig.serverUrl}\n`
    );
  }

  try {
    logger.info(gray(`\n  Generating client for ${name}... \n`));
    const findings: GenerateClientFinding[] = [];
    const result = await toolkit.generateClient({
      ...clientConfig,
      api: path,
      output: outputPath,
      config: aliasConfig,
      configDir,
      collectSpecData,
      onFinding: (finding) => findings.push(finding),
    });
    report.apis.push({ name, operations: result.operations, findings });
    // The emitted module decides what composes: `cli` reaches a run as a built-in
    // name, a path to an ejected copy, or another generator's prerequisite.
    const cliModule = result.files.find((file) => file.path.endsWith('.cli.ts'));
    if (cliModule !== undefined) {
      const importExt = clientConfig.importExt ?? 'js';
      composable.push({
        alias: name,
        cliPath: cliModule.path.replace(/\.ts$/, importExt === 'ts' ? '.ts' : '.js'),
      });
    }
    // Sibling modules (`.cli.ts`, `.zod.ts`, …) count too: the composed entry is
    // written after the per-api runs and must not land on any of them.
    for (const file of result.files) {
      seenOutputs.add(file.path);
    }
    const fileCount = `${result.files.length} ${pluralize('file', result.files.length)}`;
    const summary = `Client successfully generated: ${fileCount} (${
      result.bytes
    } bytes) at ${yellow(result.outputPath)}.`;
    logger.info('\n' + blue(summary) + '\n');
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    generateClientTelemetry.generate_client_error_category = categorizeGenerateClientError(message);
    throw new HandledError(`\n❌  Failed to generate client for ${name}.\n   ${message}\n`);
  }
}

/** The composed entry: one binary over every api that emitted a cli module, each behind
 * its alias as a namespace. */
async function writeComposedCliEntry(
  cliOutput: string,
  { configDir, seenOutputs, composable }: GenerationRun
): Promise<void> {
  const { renderComposedCliEntry } = await import('@redocly/client-generator/generate');
  const entryPath = resolvePath(configDir, cliOutput);
  if (!entryPath.endsWith('.ts')) {
    throw new HandledError(
      `\n❌  client.cliOutput must point at a TypeScript file (ending in .ts).\n   Got: ${entryPath}\n`
    );
  }
  if (seenOutputs.has(entryPath)) {
    throw new HandledError(
      `\n❌  client.cliOutput resolves to a file this run generated: ${entryPath}.\n   Give the composed entry its own path.\n`
    );
  }
  const stem = basename(entryPath, extname(entryPath));
  const content = renderComposedCliEntry(
    composable.map(({ alias, cliPath }) => ({
      alias,
      modulePath: `./${relative(dirname(entryPath), cliPath).split('\\').join('/')}`,
    })),
    stem
  );
  await mkdir(dirname(entryPath), { recursive: true });
  await writeFile(entryPath, content, 'utf-8');
  generateClientTelemetry.generate_client_composed_apis_count = composable.length;
  logger.info(
    '\n' +
      blue(
        `Composed CLI written to ${yellow(relative(process.cwd(), entryPath))} — ${composable
          .map(({ alias }) => alias)
          .join(', ')} behind one \`${stem}\` binary.`
      ) +
      '\n'
  );
}

/** A custom generator shared by several apis counts once, like the built-in names. */
const seenCustomEntries = new Set<string>();

/** Telemetry: allowlisted built-in names, custom count, and OUR helper names a
 * path generator imports — never user code, paths, or names. */
export function collectGeneratorUsage(
  entries: string[],
  knownHelpers: readonly string[],
  configDir: string
): void {
  const builtins = new Set(generateClientTelemetry.generate_client_builtin_generators ?? []);
  const toolkitImports = new Set(generateClientTelemetry.generate_client_toolkit_imports ?? []);
  const ejected = new Set(generateClientTelemetry.generate_client_ejected_generators ?? []);
  let customCount = generateClientTelemetry.generate_client_custom_generators_count ?? 0;
  // Without a generator in the options, the command generates the `typescript` client.
  for (const entry of entries.length ? entries : ['typescript']) {
    if (BUILTIN_GENERATOR_NAMES.has(entry)) {
      builtins.add(entry);
      continue;
    }
    if (seenCustomEntries.has(entry)) continue;
    seenCustomEntries.add(entry);
    customCount++;
    if (entry.startsWith('.') || isAbsolute(entry)) {
      try {
        // Relative entries resolve against the config's directory, like the pipeline does.
        const source = readFileSync(resolvePath(configDir, entry), 'utf-8');
        for (const helper of collectToolkitImports(source, knownHelpers)) {
          toolkitImports.add(helper);
        }
        const provenance = parseEjectedProvenance(source);
        if (provenance) ejected.add(`${provenance.name}@${provenance.version}`);
      } catch {
        // Unreadable path: generation fails later with its own error; nothing to record.
      }
    }
  }
  generateClientTelemetry.generate_client_builtin_generators = [...builtins];
  generateClientTelemetry.generate_client_custom_generators_count = customCount;
  generateClientTelemetry.generate_client_toolkit_imports = [...toolkitImports];
  generateClientTelemetry.generate_client_ejected_generators = [...ejected];
}

import { AUTHORING_HELPER_NAMES, type GeneratedFile } from '@redocly/client-generator';
import { HandledError, logger, pluralize } from '@redocly/openapi-core';
import { blue, yellow } from 'colorette';
import { basename, dirname, extname, relative, resolve as resolvePath } from 'node:path';

import { saveFile } from '../../utils/miscellaneous.js';
import { type CommandArgs } from '../../wrapper.js';
import { generateApiClient } from './generate-api-client.js';
import { readCliOutput, resolveTargets } from './targets.js';
import { describeGeneratorUsage, errorCategoryOf, generateClientTelemetry } from './telemetry.js';
import type { GenerateClientCommandArgv, GeneratedClient } from './types.js';

export async function handleGenerateClient(
  args: CommandArgs<GenerateClientCommandArgv>
): Promise<void> {
  try {
    await generateClients(args);
  } catch (error) {
    if (error instanceof HandledError) {
      generateClientTelemetry.generate_client_error_category = errorCategoryOf(error.message);
    }
    throw error;
  }
}

async function generateClients({
  argv,
  config,
  version,
  collectSpecData,
}: CommandArgs<GenerateClientCommandArgv>): Promise<void> {
  const targets = await resolveTargets(argv, config);

  Object.assign(
    generateClientTelemetry,
    describeGeneratorUsage(
      targets.map(({ options }) => options.generators ?? []),
      AUTHORING_HELPER_NAMES
    )
  );

  // Every API is generated before the first write, so a failure leaves the disk as it was.
  const clients: GeneratedClient[] = [];

  for (const target of targets) {
    clients.push(await generateApiClient(target, { collectSpecData, version }));
  }

  const mergedFiles = mergeFiles(clients);
  // The composed entry needs the `cli` module of every API, so a run for one `<api>` has none.
  const cliOutput = argv.api === undefined ? readCliOutput(config) : undefined;
  const composedCli =
    cliOutput === undefined ? undefined : await composeCliEntry(cliOutput, clients);

  for (const file of mergedFiles) {
    writeFile(file.path, file.content);
  }

  for (const { files, outputPath } of clients) {
    const fileCount = `${files.length} ${pluralize('file', files.length)}`;
    const bytes = files.reduce((sum, file) => sum + Buffer.byteLength(file.content), 0);
    printResult(
      `Client successfully generated: ${fileCount} (${bytes} bytes) at ${yellow(outputPath)}.`
    );
  }

  if (composedCli !== undefined) {
    const { path, content } = composedCli.file;

    writeFile(path, content);

    generateClientTelemetry.generate_client_composed_apis_count = composedCli.apiNames.length;

    const binaryName = basename(path, extname(path));

    printResult(
      `Composed CLI written to ${yellow(path)} — ${composedCli.apiNames.join(', ')} behind one \`${binaryName}\` binary.`
    );
  }

  if (argv.report !== undefined) {
    // What each API of the run produced, for a tool that acts on it.
    const report = {
      apis: clients.map(({ name, operations, findings }) => ({ name, operations, findings })),
    };
    writeFile(resolvePath(argv.report), JSON.stringify(report, null, 2) + '\n');
  }
}

/** Writes a file of the run. A failure names the path: its folder can be read-only, or a file. */
function writeFile(path: string, content: string): void {
  try {
    saveFile(path, content);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new HandledError(`\n❌  Could not write ${path}.\n   ${message}\n`);
  }
}

/** A result line, in the style of the other `generate-*` commands. */
function printResult(message: string): void {
  logger.info(`\n${blue(message)}\n`);
}

/**
 * The files of the run, one for each path. Two APIs can generate the same file, such as a runtime
 * module in a folder that they share. They cannot generate two files with one path and
 * different content.
 */
function mergeFiles(clients: readonly GeneratedClient[]): GeneratedFile[] {
  const fileByPath = new Map<string, { content: string; apiName: string }>();
  for (const { name: apiName, files } of clients) {
    for (const { path, content } of files) {
      const written = fileByPath.get(path);
      if (written !== undefined && written.content !== content) {
        throw new HandledError(
          `\n❌  Two APIs write to the same path: ${path}.\n   The files of ${written.apiName} and ${apiName} differ. Change the \`clientOutput\` of one of them.\n`
        );
      }
      fileByPath.set(path, { content, apiName });
    }
  }
  return [...fileByPath].map(([path, { content }]) => ({ path, content }));
}

type ComposedCliEntry = {
  file: GeneratedFile;
  /** The APIs whose commands the entry holds. */
  apiNames: string[];
};

/**
 * The file of `client.cliOutput`: one command-line program over the `cli` modules of the run,
 * with the commands of each API under the name of the API, as in `cafe kitchen createOrder`.
 * Nothing when no API generated a `cli` module.
 */
async function composeCliEntry(
  entryPath: string,
  clients: readonly GeneratedClient[]
): Promise<ComposedCliEntry | undefined> {
  // The files decide which API takes part, and not its `generators`: the `cli` module also comes
  // from an ejected copy of the generator, or as a prerequisite of another generator.
  const cliModules = clients.flatMap((client) => {
    const cliModule = client.files.find((file) => file.path.endsWith('.cli.ts'));
    return cliModule === undefined ? [] : [{ client, cliModule }];
  });
  if (cliModules.length === 0) return undefined;

  if (!entryPath.endsWith('.ts')) {
    throw new HandledError(
      `\n❌  client.cliOutput must point at a TypeScript file (ending in .ts).\n   Got: ${entryPath}\n`
    );
  }
  if (clients.some(({ files }) => files.some((file) => file.path === entryPath))) {
    throw new HandledError(
      `\n❌  client.cliOutput resolves to a file this run generated: ${entryPath}.\n   Give the composed entry its own path.\n`
    );
  }

  const { renderComposedCliEntry } = await import('@redocly/client-generator/generate');
  const content = renderComposedCliEntry(
    cliModules.map(({ client, cliModule }) => ({
      alias: client.name,
      modulePath: importSpecifier(entryPath, cliModule.path, client.options.importExt),
    })),
    basename(entryPath, extname(entryPath))
  );
  return {
    file: { path: entryPath, content },
    apiNames: cliModules.map(({ client }) => client.name),
  };
}

/** The specifier that the file at `fromPath` imports the generated module at `modulePath` with. */
function importSpecifier(fromPath: string, modulePath: string, importExt: 'js' | 'ts' = 'js') {
  const importedPath = modulePath.replace(/\.ts$/, `.${importExt}`);
  const relativePath = relative(dirname(fromPath), importedPath).replaceAll('\\', '/');
  return relativePath.startsWith('.') ? relativePath : `./${relativePath}`;
}

import {
  BUILTIN_GENERATOR_NAMES,
  generateClient,
  type CustomGenerator,
} from '@redocly/client-generator';
import {
  formatProblems,
  getTotals,
  HandledError,
  isAbsoluteUrl,
  logger,
  pluralize,
  type NormalizedProblem,
} from '@redocly/openapi-core';
import { gray } from 'colorette';
import { readFile } from 'node:fs/promises';
import { basename, dirname, isAbsolute, resolve as resolvePath } from 'node:path';
import { pathToFileURL } from 'node:url';

import type { CommandArgs } from '../../wrapper.js';
import { assertWithinDir } from '../split/utils/assert-within-dir.js';
import { loadDescription } from './description.js';
import type { ClientTarget, GenerateClientCommandArgv, GeneratedClient } from './types.js';

/**
 * Generates the client of one API and writes nothing.
 * A failure comes back as one error that names the API, whatever threw it: the import of a custom
 * generator, the description, or the generator.
 */
export async function generateApiClient(
  target: ClientTarget,
  {
    collectSpecData,
    version,
  }: Pick<CommandArgs<GenerateClientCommandArgv>, 'collectSpecData' | 'version'>
): Promise<GeneratedClient> {
  const { name, api, config, outputPath } = target;
  const { setup, generators = [], ...options } = target.options;
  const outputFolder = dirname(outputPath);

  logger.info(gray(`\n  Generating client for ${name}... \n`));

  try {
    const loadedGenerators = await loadGenerators(generators);

    const description = await loadDescription(api, config, collectSpecData);
    printProblems(description.problems, version);

    const { files, problems, findings, operations } = await generateClient({
      ...options,
      ...loadedGenerators,
      api: description.document,
      outputFileName: basename(outputPath),
      setupSource: setup === undefined ? undefined : await readFile(setup, 'utf-8'),
    });

    printProblems(problems, version);

    for (const finding of findings) {
      logger.warn(`generate-client: ${finding.message}\n`);
    }

    return {
      ...target,
      files: files.map((file) => {
        const path = resolvePath(outputFolder, file.path);
        // A custom generator names its files, and a name can lead out of the folder of the client.
        if (path === outputFolder) {
          throw new HandledError(
            `Refusing to write "${file.path}": path must name a file inside the output directory.`
          );
        }
        assertWithinDir(outputFolder, path, file.path);
        return { ...file, path };
      }),
      findings,
      operations,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new HandledError(`\n❌  Failed to generate client for ${name}.\n   ${message}\n`);
  }
}

/** Prints the problems of the description and throws when one of them is an error. */
function printProblems(problems: NormalizedProblem[], version: string): void {
  if (problems.length === 0) return;
  const totals = getTotals(problems);
  formatProblems(problems, { totals, version, maxProblems: problems.length });
  if (totals.errors === 0) return;
  throw new Error(`The API description has ${totals.errors} ${pluralize('error', totals.errors)}.`);
}

/**
 * Imports the custom generators of a selection: every entry that is not the name of a built-in
 * generator is the absolute path of a module, or the name of a package.
 * Returns the selection with each custom generator under the name that it declares.
 */
async function loadGenerators(
  entries: readonly string[]
): Promise<{ generators: string[]; customGenerators: CustomGenerator[] }> {
  const generators: string[] = [];
  const customGenerators: CustomGenerator[] = [];

  for (const entry of entries) {
    if (BUILTIN_GENERATOR_NAMES.includes(entry)) {
      generators.push(entry);
      continue;
    }
    const customGenerator = await importGenerator(entry);
    customGenerators.push(customGenerator);
    generators.push(customGenerator.name);
  }
  return { generators, customGenerators };
}

async function importGenerator(specifier: string): Promise<CustomGenerator> {
  // Without this, the old name is imported as a package, and the error hides the rename.
  if (specifier === 'sdk') {
    throw new Error(
      'The "sdk" generator is now named "typescript". Update the `generators` list or the --generator flag.'
    );
  }
  // A URL would reach `import()`, and a `data:` URL runs code straight from the configuration.
  if (isAbsoluteUrl(specifier.toLowerCase())) {
    throw new Error(
      `Remote generator modules are not supported — use a local path or a package name. Got: ${specifier}`
    );
  }
  const isPath = isAbsolute(specifier);
  // An ejected generator is TypeScript, and Node runs it by stripping the types. A Node without
  // that fails with ERR_UNKNOWN_FILE_EXTENSION, which does not say what to do.
  if (isPath && specifier.endsWith('.ts') && !process.features.typescript) {
    throw new Error(
      `Generator "${specifier}" is TypeScript, which this Node cannot run directly — use Node 22.18, 23.6, or newer.`
    );
  }
  let module: { default?: unknown; generator?: unknown };
  try {
    module = await import(isPath ? pathToFileURL(specifier).href : specifier);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Could not load generator "${specifier}": ${message}`);
  }
  const generator = module.default ?? module.generator;
  if (generator === undefined || generator === null) {
    throw new Error(
      `Generator module "${specifier}" must export a generator (a default export or a \`generator\` export built with \`defineGenerator\`).`
    );
  }
  // The package checks the shape of the generator when it registers it.
  return generator as CustomGenerator;
}

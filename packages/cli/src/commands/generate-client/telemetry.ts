// What `generate-client` reports to telemetry. The telemetry page of the docs promises that the
// content of user code, paths, and the names of custom generators are never sent: only the names
// of our own exports that a custom generator imports, counts, and error categories.

import { readFileSync } from 'node:fs';
import { isAbsolute } from 'node:path';

export type GenerateClientErrorCategory =
  | 'no-api'
  | 'output-for-many-apis'
  | 'output-extension'
  | 'output-conflict'
  | 'server-url'
  | 'description'
  | 'pagination'
  | 'generator-load'
  | 'generator-run'
  | 'not-supported'
  | 'other';

export type GenerateClientTelemetry = {
  generate_client_builtin_generators?: string[];
  generate_client_custom_generators_count?: number;
  generate_client_toolkit_imports?: string[];
  generate_client_error_category?: GenerateClientErrorCategory;
  /** The ejected built-in generators of the run, as `<name>@<version it was ejected from>`. */
  generate_client_ejected_generators?: string[];
  /** The number of APIs in the composed CLI entry (`client.cliOutput`), when the run wrote one. */
  generate_client_composed_apis_count?: number;
};

/** Filled by the command, and sent by the command wrapper. */
export const generateClientTelemetry: GenerateClientTelemetry = {};

/**
 * The names that telemetry may send: any other generator belongs to the user and is only counted.
 * A copy of the list in `@redocly/client-generator`, because `utils/telemetry.ts` loads at
 * startup and that package does not. A unit test keeps the two lists equal.
 */
export const BUILTIN_GENERATOR_NAMES = new Set([
  'typescript',
  'zod',
  'tanstack-query',
  'tanstack-query-vue',
  'tanstack-query-svelte',
  'tanstack-query-solid',
  'swr',
  'transformers',
  'mock',
  'cli',
  'python',
  'go',
  'php',
  'java',
]);

/**
 * What the run uses: the built-in generators by name, the number of custom ones, and what the
 * custom generators in files import from us. `selections` holds the `generators` of each API,
 * with the paths absolute.
 */
export function describeGeneratorUsage(
  selections: readonly string[][],
  helperNames: readonly string[]
): GenerateClientTelemetry {
  // An API that selects no generator gets the `typescript` client.
  const entries = new Set(
    selections.flatMap((selection) => (selection.length > 0 ? selection : ['typescript']))
  );
  const customEntries = [...entries].filter((entry) => !BUILTIN_GENERATOR_NAMES.has(entry));
  const sources = customEntries.filter((entry) => isAbsolute(entry)).flatMap(readSource);
  return {
    generate_client_builtin_generators: [...entries].filter((entry) =>
      BUILTIN_GENERATOR_NAMES.has(entry)
    ),
    generate_client_custom_generators_count: customEntries.length,
    generate_client_toolkit_imports: [
      ...new Set(sources.flatMap((source) => collectToolkitImports(source, helperNames))),
    ],
    generate_client_ejected_generators: [
      ...new Set(sources.flatMap((source) => readEjectedOrigin(source) ?? [])),
    ],
  };
}

/** The text of a generator file. Nothing for a file that cannot be read: its import fails later. */
function readSource(path: string): string[] {
  try {
    return [readFileSync(path, 'utf-8')];
  } catch {
    return [];
  }
}

const TOOLKIT_IMPORT =
  /import\s*(?:type\s*)?\{([^}]*)\}\s*from\s*['"]@redocly\/client-generator(?:\/generate)?['"]/g;

/**
 * The names in `helperNames` that the source imports from `@redocly/client-generator`.
 * Approximate on purpose: the regular expression also matches an import in a comment. The result
 * feeds a histogram and gates nothing, and a parser would bring `typescript` into the command.
 */
export function collectToolkitImports(source: string, helperNames: readonly string[]): string[] {
  const importedNames = [...source.matchAll(TOOLKIT_IMPORT)].flatMap(([, specifiers]) =>
    specifiers.split(',').map((specifier) =>
      specifier
        .trim()
        .replace(/^type\s+/, '')
        .split(/\s+as\s+/)[0]
        .trim()
    )
  );
  return helperNames.filter((helperName) => importedNames.includes(helperName));
}

const EJECT_HEADER =
  /^\/\/ Ejected from @redocly\/client-generator@([\w.-]+) — the built-in "([a-z-]+)" generator\./;

/**
 * The `<name>@<version>` in the header that `eject-generator` writes, for a built-in name.
 * The header is our own text, so it holds nothing that the user wrote.
 */
export function readEjectedOrigin(source: string): string | undefined {
  const [, version, name] = source.match(EJECT_HEADER) ?? [];
  return BUILTIN_GENERATOR_NAMES.has(name) ? `${name}@${version}` : undefined;
}

/** The category of a failure of the command, from its message. The message is never sent. */
export function errorCategoryOf(message: string): GenerateClientErrorCategory {
  if (message.includes('No API to generate')) return 'no-api';
  if (message.includes("--output can't target multiple APIs")) return 'output-for-many-apis';
  if (
    message.includes('output must be a path that ends in .ts') ||
    message.includes('client.cliOutput must point at a TypeScript file')
  ) {
    return 'output-extension';
  }
  if (
    message.includes('Two APIs write to the same path') ||
    message.includes('client.cliOutput resolves to a file this run generated')
  ) {
    return 'output-conflict';
  }
  if (message.includes('serverUrl must be')) return 'server-url';
  if (message.includes('The API description has ')) return 'description';
  if (message.includes('Invalid pagination configuration')) return 'pagination';
  if (
    message.includes('Could not load generator') ||
    /Generator "[^"]+" not found\./.test(message) ||
    message.includes('must export a generator') ||
    message.includes('is TypeScript, which this Node cannot run directly')
  ) {
    return 'generator-load';
  }
  if (/Generator "[^"]+" failed:/.test(message)) return 'generator-run';
  if (
    message.includes('Unknown generator') ||
    message.includes('does not support') ||
    message.includes('The "sdk" generator is now named "typescript"')
  ) {
    return 'not-supported';
  }
  return 'other';
}

import Ajv2020, { type ErrorObject, type ValidateFunction } from '@redocly/ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import * as yaml from 'js-yaml';
import { readFileSync } from 'node:fs';
import * as path from 'node:path';

import { resolveProjectRoot, resolvePathInProjectRoot } from '../../core/project-root.js';
import { REALM_FRONT_MATTER_SCHEMA } from '../../data/realm-front-matter-schema.js';
import { filterByTypes } from '../../parser/index.js';
import type { Token } from '../../parser/types.js';
import { isPlainObject } from '../../utils/is-plain-object.js';
import type { TokenRule } from '../types.js';
import { fileMatchesAnyPattern } from '../utils.js';

// Built-in schemas that can be selected by name.
const BUILT_IN_SCHEMAS: Record<string, Record<string, unknown>> = {
  realm: REALM_FRONT_MATTER_SCHEMA,
};

// CJS/ESM interop: the ajv build exports the constructor as `default`.
const AjvConstructor = (Ajv2020 as unknown as { default?: typeof Ajv2020 }).default ?? Ajv2020;

type SchemaMapping = {
  files?: string[];
  // An inline schema object, or the name of a built-in one (`realm`).
  schema?: Record<string, unknown> | string;
  schemaFile?: string;
  // Reject keys the schema does not define. Off by default: pages carry
  // project data that Markdoc templates read back through `$frontmatter`.
  strict?: boolean;
};

type ValidatorEntry = { validate: ValidateFunction } | { failure: string };
const validatorCache = new WeakMap<
  object,
  { configDir: string; root: string; entry: ValidatorEntry }
>();

// A schema that cannot load or compile is reported at the rule's severity.
// A thrown error would only be a warning and would not fail the run.
// A cached validator serves only the config folder and the project root that it was built for,
// because a `schemaFile` depends on both.
function validatorFor(mapping: SchemaMapping, configDir: string, root: string): ValidatorEntry {
  const cached = validatorCache.get(mapping);
  if (cached && cached.configDir === configDir && cached.root === root) return cached.entry;

  const entry = buildValidator(mapping, configDir, root);
  validatorCache.set(mapping, { configDir, root, entry });
  return entry;
}

function buildValidator(mapping: SchemaMapping, configDir: string, root: string): ValidatorEntry {
  let schema: Record<string, unknown> | string | undefined = mapping.schema;
  if (typeof schema === 'string') {
    const builtIn = BUILT_IN_SCHEMAS[schema];
    if (!builtIn) {
      return {
        failure: `unknown built-in schema "${schema}" (available: ${Object.keys(BUILT_IN_SCHEMAS).join(', ')})`,
      };
    }
    schema = builtIn;
  }
  if (schema === undefined && typeof mapping.schemaFile === 'string') {
    // The path resolves from the folder of the config file, and the file must be inside the
    // project root. The messages have no content of a file outside it.
    const located = resolvePathInProjectRoot(
      resolveProjectRoot(root),
      path.resolve(configDir, mapping.schemaFile)
    );
    if (located.status === 'outside-root') {
      return { failure: `schemaFile "${mapping.schemaFile}" is outside the project root` };
    }
    if (located.status === 'missing') {
      return {
        failure: `cannot read schemaFile "${mapping.schemaFile}" (the file does not exist)`,
      };
    }
    let raw: string;
    try {
      raw = readFileSync(located.realPath, 'utf8');
    } catch (error) {
      return {
        failure: `cannot read schemaFile "${mapping.schemaFile}" (${error instanceof Error ? error.message : String(error)})`,
      };
    }
    try {
      schema = yaml.load(raw, { schema: yaml.CORE_SCHEMA }) as Record<string, unknown>;
    } catch (error) {
      return {
        failure: `schemaFile "${mapping.schemaFile}" is not valid YAML (${error instanceof Error ? error.message.split('\n')[0] : String(error)})`,
      };
    }
  }
  if (!isPlainObject(schema)) {
    return {
      failure:
        'each schemas entry needs a `schema` object, a built-in schema name, or a `schemaFile` path',
    };
  }

  // `strict` rejects unknown keys, unless the schema sets `additionalProperties` itself.
  const compiled =
    mapping.strict === true && !('additionalProperties' in schema)
      ? { ...schema, additionalProperties: false }
      : schema;

  const ajv = new (AjvConstructor as any)({ allErrors: true, strict: false });
  (addFormats as any)(ajv); // mismatching AJV typing due to fork
  try {
    return { validate: ajv.compile(compiled) };
  } catch (error) {
    return {
      failure: `schema does not compile (${error instanceof Error ? error.message : String(error)})`,
    };
  }
}

// A value that fails `anyOf`/`oneOf` gives one error per branch plus a summary.
// Keep the summary and drop the branch errors at the same path.
function collapseBranchErrors(errors: ErrorObject[]): ErrorObject[] {
  const branchPaths = new Set(
    errors
      .filter((error) => error.keyword === 'anyOf' || error.keyword === 'oneOf')
      .map((error) => error.instancePath)
  );
  if (branchPaths.size === 0) return errors;
  return errors.filter(
    (error) =>
      error.keyword === 'anyOf' || error.keyword === 'oneOf' || !branchPaths.has(error.instancePath)
  );
}

// JSON pointer unescape: `~1` is `/` and `~0` is `~`.
function pointerSegments(instancePath: string): string[] {
  if (instancePath === '') return [];
  return instancePath
    .slice(1)
    .split('/')
    .map((segment) => segment.replace(/~1/g, '/').replace(/~0/g, '~'));
}

// Finds the line of a top-level key, so a nested error still points at a line.
// The key may be quoted.
function lineForKey(key: string, valueLines: Token[], blockStartLine: number): number {
  const candidates = [`${key}:`, `'${key}':`, `"${key}":`];
  for (const line of valueLines) {
    const text = line.text;
    if (candidates.some((candidate) => text.startsWith(candidate))) return line.startLine;
  }
  return blockStartLine;
}

export const frontMatter: TokenRule = {
  name: 'front-matter',
  tags: ['structure'],
  fixable: false,
  defaults: {
    message: 'Front matter: %s',
    schemas: [],
  },
  check(ctx) {
    const schemas = (ctx.config.schemas ?? []) as SchemaMapping[];
    if (!Array.isArray(schemas) || schemas.length === 0) return;

    const mapping = schemas.find(
      (entry) =>
        Array.isArray(entry.files) &&
        fileMatchesAnyPattern(ctx.filePath, entry.files, ctx.configDir)
    );
    if (!mapping) return;
    const entry = validatorFor(mapping, ctx.configDir, ctx.root);
    if ('failure' in entry) {
      ctx.onError({ line: 1, context: entry.failure });
      return;
    }
    const validate = entry.validate;

    const block = filterByTypes(ctx.tree, ['yaml'])[0];
    const blockStartLine = block?.startLine ?? 1;
    const valueLines = block?.children.filter((child) => child.type === 'yamlValue') ?? [];

    let data: unknown = {};
    if (block) {
      const source = valueLines.map((line) => line.text).join('\n');
      try {
        // CORE_SCHEMA keeps timestamps as strings, which is what JSON Schema sees.
        data = yaml.load(source, { schema: yaml.CORE_SCHEMA }) ?? {};
      } catch (error) {
        ctx.onError({
          line: blockStartLine,
          context: `not valid YAML (${error instanceof Error ? error.message.split('\n')[0] : String(error)})`,
        });
        return;
      }
    }

    if (validate(data)) return;
    for (const error of collapseBranchErrors(validate.errors ?? [])) {
      const segments = pointerSegments(error.instancePath);
      // For additionalProperties the error is on the object; the extra key is in params.
      const extraKey =
        error.keyword === 'additionalProperties'
          ? (error.params as { additionalProperty?: string }).additionalProperty
          : undefined;
      const keyForLine = extraKey ?? segments[0];
      const line =
        keyForLine === undefined
          ? blockStartLine
          : lineForKey(keyForLine, valueLines, blockStartLine);
      const at =
        segments.length === 0
          ? extraKey === undefined
            ? 'front matter'
            : `'${extraKey}'`
          : `'${segments.join('.')}'`;
      const message =
        extraKey === undefined
          ? (error.message ?? 'does not match the schema')
          : 'is not an allowed property';
      ctx.onError({ line, context: `${at} ${message}` });
    }
  },
};

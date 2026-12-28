import { type BaseResolver, type Document, resolveDocument } from '../resolve.js';
import { type NormalizedNodeType } from '../types/index.js';
import { isPlainObject } from '../utils/is-plain-object.js';
import { IDENTIFIER_KEYWORDS } from '../utils/to-ajv-schema.js';
import { normalizeVisitors, type Oas3Visitor } from '../visitors.js';
import { walkDocument, type WalkContext } from '../walk.js';

/**
 * Every copy of a dereferenced schema repeats its identifiers, and JSON Schema allows each only once.
 * They stay when the bundle needs them: for a `$ref` to a schema that was not replaced, or a `$dynamicRef`.
 * The schemas are collected after the decorators, because a decorator can remove or replace a schema.
 */
export async function omitSchemaIdentifiers(opts: {
  document: Document;
  rootType: NormalizedNodeType;
  types: Record<string, NormalizedNodeType>;
  externalRefResolver: BaseResolver;
  ctx: WalkContext;
}): Promise<Document> {
  const { document, rootType, types, externalRefResolver, ctx } = opts;
  const identifiedSchemas = new Set<Record<string, unknown>>();
  let areIdentifiersNeeded = false;

  const visitor: Oas3Visitor = {
    ref(_node, { type }) {
      areIdentifiersNeeded ||= type.name === 'Schema';
    },
    Schema(schema: unknown) {
      if (!isPlainObject(schema)) return;
      areIdentifiersNeeded ||= '$dynamicRef' in schema;
      if ([...IDENTIFIER_KEYWORDS].some((keyword) => keyword in schema)) {
        identifiedSchemas.add(schema);
      }
    },
  };
  walkDocument({
    document,
    rootType,
    normalizedVisitors: normalizeVisitors(
      [{ severity: 'error', ruleId: 'omit-schema-identifiers', visitor }],
      types
    ),
    resolvedRefMap: await resolveDocument({
      rootDocument: document,
      rootType,
      externalRefResolver,
    }),
    ctx,
  });
  if (identifiedSchemas.size === 0 || areIdentifiersNeeded) {
    return document;
  }

  // The resolver can use the parsed files again, and then it needs every `$anchor`.
  const copy = structuredClone({ parsed: document.parsed, schemas: [...identifiedSchemas] });
  for (const schema of copy.schemas) {
    // JSON Schema allows a `$schema` in a nested schema only next to an `$id`.
    if ('$id' in schema) {
      delete schema.$schema;
    }
    for (const keyword of IDENTIFIER_KEYWORDS) {
      delete schema[keyword];
    }
  }
  return { ...document, parsed: copy.parsed };
}

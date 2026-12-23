import { getMajorSpecVersion } from '../detect-spec.js';
import { type SpecVersion } from '../oas-types.js';
import { type Document } from '../resolve.js';
import { isPlainObject } from '../utils/is-plain-object.js';

type SchemaKeywords = { $id?: unknown; $schema?: unknown };

const SCHEMA_IDENTIFIERS = ['$id', '$anchor', '$dynamicAnchor'];
const DRAFT_07_DIALECT = /^https?:\/\/json-schema\.org\/draft-07\/schema#?$/;
// The dialects of OpenAPI extend draft 2020-12.
const DRAFT_2020_12_DIALECT =
  /^https:\/\/(json-schema\.org\/draft\/2020-12\/schema|spec\.openapis\.org\/oas\/3\.\d\/dialect\/[\w-]+)#?$/;

/**
 * Every copy of a dereferenced schema repeats its identifiers, and JSON Schema allows each only once.
 * They stay when something in the bundle needs them: a `$ref` that was not replaced, a `$dynamicRef`,
 * or a `$schema` with another dialect, which a nested schema can have only next to an `$id`.
 */
export function omitSchemaIdentifiers(
  document: Document,
  specVersion: SpecVersion,
  dereferencedSchemas: SchemaKeywords[]
): Document {
  const schemas = dereferencedSchemas.filter((schema) =>
    SCHEMA_IDENTIFIERS.some((identifier) => identifier in schema)
  );
  const jsonSchemaDialect = isPlainObject(document.parsed)
    ? document.parsed.jsonSchemaDialect
    : undefined;
  const areIdentifiersNeeded = dereferencedSchemas.some(
    (schema) =>
      '$ref' in schema ||
      '$dynamicRef' in schema ||
      ('$schema' in schema && !isDefaultDialect(schema.$schema, specVersion, jsonSchemaDialect))
  );
  if (schemas.length === 0 || areIdentifiersNeeded) {
    return document;
  }

  // The resolver can use the parsed files again, and then it needs every `$anchor`.
  const copy = structuredClone({ parsed: document.parsed, schemas });
  for (const schema of copy.schemas) {
    if ('$id' in schema) {
      delete schema.$schema;
    }
    for (const identifier of SCHEMA_IDENTIFIERS) {
      Reflect.deleteProperty(schema, identifier);
    }
  }
  return { ...document, parsed: copy.parsed };
}

function isDefaultDialect(dialect: unknown, specVersion: SpecVersion, jsonSchemaDialect: unknown) {
  // OpenAPI 2.0 and 3.0 have no `$schema`, so it cannot set a dialect there.
  if (specVersion === 'oas2' || specVersion === 'oas3_0') {
    return true;
  }
  if (jsonSchemaDialect !== undefined) {
    return dialect === jsonSchemaDialect;
  }
  const isBasedOnDraft07 = ['async2', 'async3', 'openrpc1'].includes(
    getMajorSpecVersion(specVersion)
  );
  return (isBasedOnDraft07 ? DRAFT_07_DIALECT : DRAFT_2020_12_DIALECT).test(String(dialect));
}

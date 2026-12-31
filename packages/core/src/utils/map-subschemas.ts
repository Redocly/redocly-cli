import { isPlainObject } from './is-plain-object.js';

// The keywords of a Schema Object that hold a schema or a list of schemas.
const SCHEMA_KEYWORDS = new Set([
  'items',
  'prefixItems',
  'contains',
  'additionalProperties',
  'unevaluatedItems',
  'unevaluatedProperties',
  'propertyNames',
  'allOf',
  'anyOf',
  'oneOf',
  'not',
  'if',
  'then',
  'else',
  'contentSchema',
]);

// The keywords of a Schema Object that hold a map of schemas.
const SCHEMA_MAP_KEYWORDS = new Set([
  'properties',
  'patternProperties',
  'dependentSchemas',
  '$defs',
  'definitions',
]);

/**
 * Returns a copy of the schema in which `convert` replaced each schema that a keyword holds.
 * The value of any other keyword, such as an example, stays as it is.
 */
export function mapSubschemas(
  schema: Record<string, unknown>,
  convert: (subschema: unknown, keyword: string) => unknown
): Record<string, unknown> {
  const mapped = { ...schema };
  for (const [keyword, value] of Object.entries(schema)) {
    if (SCHEMA_KEYWORDS.has(keyword)) {
      mapped[keyword] = Array.isArray(value)
        ? value.map((item) => convert(item, keyword))
        : convert(value, keyword);
    } else if (SCHEMA_MAP_KEYWORDS.has(keyword) && isPlainObject(value)) {
      mapped[keyword] = Object.fromEntries(
        Object.entries(value).map(([name, item]) => [name, convert(item, keyword)])
      );
    }
  }
  return mapped;
}

import { isPlainObject } from '@redocly/openapi-core';

/**
 * Returns the schemas inside a schema that check the same value as the schema itself.
 */
export function getInPlaceSubschemas(schema: unknown): Record<string, unknown>[] {
  if (!isPlainObject(schema)) {
    return [];
  }

  const { allOf, anyOf, oneOf, dependentSchemas } = schema;
  return [
    allOf,
    anyOf,
    oneOf,
    schema.if,
    schema.then,
    schema.else,
    isPlainObject(dependentSchemas) ? Object.values(dependentSchemas) : undefined,
  ]
    .flat()
    .filter((subschema) => isPlainObject(subschema));
}

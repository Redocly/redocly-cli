import { isPlainObject } from '@redocly/openapi-core';

/**
 * Returns the schemas inside a schema that check the same value as the schema itself.
 */
export function getInPlaceSubschemas(schema: Record<string, unknown>): Record<string, unknown>[] {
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

/**
 * Returns the given schemas and all the schemas inside them that check the same value.
 */
export function getAppliedSchemas(schemas: unknown[]): Record<string, unknown>[] {
  // A schema added in the loop is visited too, and a schema that contains itself is added once.
  const appliedSchemas = new Set(schemas.filter((schema) => isPlainObject(schema)));
  for (const schema of appliedSchemas) {
    getInPlaceSubschemas(schema).forEach((subschema) => appliedSchemas.add(subschema));
  }
  return Array.from(appliedSchemas);
}

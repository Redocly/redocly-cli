import { createAjv, isPlainObject, toAjvSchema } from '@redocly/openapi-core';

import type { InputSchema } from '../../../types.js';
import { getInPlaceSubschemas } from './get-in-place-subschemas.js';

type MappedValue = {
  [key: string]: any;
};

export function resolveInputValuesToSchema(
  value: any,
  schema: InputSchema,
  onInvalid?: (problems: string) => void
): MappedValue {
  if (!schema || Object.keys(schema).length === 0) {
    return {};
  }

  const ajv = createAjv('2020', {
    useDefaults: true,
    coerceTypes: true,
    // An invalid inputs schema stops the run with the place of the mistake.
    validateSchema: true,
    // Ajv stops on a discriminator that has no `const` or `enum` in its variants.
    discriminator: false,
  });

  // The Arazzo description is dereferenced, so a recursive schema holds a copy of itself.
  const validate = ajv.compile(toAjvSchema(schema));
  // An object stays an object when its undeclared values are removed.
  const result = removeUndeclaredValues({ ...value }, [schema]) as MappedValue;

  // Removal of extra properties, defaults, and coercion happen first, so only the problems the user has to fix are reported.
  if (!validate(result) && onInvalid) {
    onInvalid(ajv.errorsText(validate.errors, { dataVar: 'inputs' }));
  }

  return result;
}

// One `--input` goes to every workflow, and the whole environment goes through the `env` schema, so
// the values that the schemas do not declare are removed. Ajv can remove them too, but it looks at
// one schema at a time, so each `allOf` schema removes the values of the others.
function removeUndeclaredValues(value: unknown, schemas: unknown[]): unknown {
  // A schema added in the loop is visited too, and a schema that contains itself is added once.
  const appliedSchemas = new Set(schemas.filter((schema) => isPlainObject(schema)));
  for (const schema of appliedSchemas) {
    getInPlaceSubschemas(schema).forEach((subschema) => appliedSchemas.add(subschema));
  }

  if (appliedSchemas.size === 0) {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map((item, index) =>
      removeUndeclaredValues(
        item,
        Array.from(appliedSchemas, ({ prefixItems, items }) =>
          Array.isArray(prefixItems) && index < prefixItems.length ? prefixItems[index] : items
        )
      )
    );
  }

  if (!isPlainObject(value)) {
    return value;
  }

  const declaresProperties = Array.from(appliedSchemas).some(
    (schema) => schema.properties !== undefined || schema.additionalProperties !== undefined
  );
  return Object.fromEntries(
    Object.entries(value).flatMap(([name, propertyValue]) => {
      const propertySchemas = Array.from(appliedSchemas).flatMap((schema) =>
        getPropertySchemas(schema, name)
      );
      return declaresProperties && propertySchemas.length === 0
        ? []
        : [[name, removeUndeclaredValues(propertyValue, propertySchemas)]];
    })
  );
}

function getPropertySchemas(
  { properties, patternProperties }: Record<string, unknown>,
  name: string
): unknown[] {
  const ownSchemas =
    isPlainObject(properties) && Object.hasOwn(properties, name) ? [properties[name]] : [];
  const patternSchemas = isPlainObject(patternProperties)
    ? Object.entries(patternProperties)
        .filter(([pattern]) => new RegExp(pattern, 'u').test(name))
        .map(([, schema]) => schema)
    : [];
  return [...ownSchemas, ...patternSchemas];
}

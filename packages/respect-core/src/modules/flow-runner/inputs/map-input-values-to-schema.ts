import { createAjv, isPlainObject, toAjvSchema } from '@redocly/openapi-core';

import type { InputSchema } from '../../../types.js';
import { getAppliedSchemas } from './get-in-place-subschemas.js';

type MappedValue = {
  [key: string]: any;
};

export function resolveInputValuesToSchema(
  value: any,
  schema: InputSchema,
  onInvalid?: (problems: string[]) => void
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
    onInvalid(
      (validate.errors ?? []).map(({ instancePath, message }) => `inputs${instancePath} ${message}`)
    );
  }

  return result;
}

// One `--input` goes to every workflow, so the values that the schemas do not declare are removed.
// Ajv can remove them too, but it looks at one schema at a time, so each `allOf` schema removes the
// values of the others.
function removeUndeclaredValues(value: unknown, schemas: unknown[]): unknown {
  const appliedSchemas = getAppliedSchemas(schemas);
  if (appliedSchemas.length === 0) {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map((item, index) =>
      removeUndeclaredValues(
        item,
        appliedSchemas.map((schema) => getItemSchema(schema, index))
      )
    );
  }

  if (!isPlainObject(value)) {
    return value;
  }

  const declaresProperties = appliedSchemas.some(
    ({ properties, additionalProperties }) =>
      properties !== undefined || additionalProperties !== undefined
  );
  const declaredValues: [string, unknown][] = [];
  for (const [name, propertyValue] of Object.entries(value)) {
    const propertySchemas = appliedSchemas.flatMap((schema) => getPropertySchemas(schema, name));
    if (propertySchemas.length > 0 || !declaresProperties) {
      declaredValues.push([name, removeUndeclaredValues(propertyValue, propertySchemas)]);
    }
  }
  return Object.fromEntries(declaredValues);
}

/**
 * Returns the environment variables that the `env` property of the inputs schema names,
 * or `undefined` when it names none, because then `env` is an ordinary input.
 */
export function getDeclaredEnv(
  env: Record<string, string>,
  schema: InputSchema
): Record<string, string> | undefined {
  // A boolean `env` schema declares no variables.
  const envSchemas = getAppliedSchemas(
    getAppliedSchemas([schema]).map(({ properties }) =>
      isPlainObject(properties) ? properties.env : undefined
    )
  );
  // The environment holds every variable of the process, also the secret ones, so only the variables
  // that the schemas name are passed.
  if (!envSchemas.some(({ properties, patternProperties }) => properties || patternProperties)) {
    return undefined;
  }
  return Object.fromEntries(
    Object.entries(env).filter(([name]) =>
      envSchemas.some((envSchema) => getNamedPropertySchemas(envSchema, name).length > 0)
    )
  );
}

export function getItemSchema(
  { prefixItems, items }: Record<string, unknown>,
  index: number
): unknown {
  return Array.isArray(prefixItems) && index < prefixItems.length ? prefixItems[index] : items;
}

export function getPropertySchemas(schema: Record<string, unknown>, name: string): unknown[] {
  const namedSchemas = getNamedPropertySchemas(schema, name);
  const { additionalProperties } = schema;
  // `additionalProperties` applies only to the names that its own schema does not declare
  return namedSchemas.length === 0 && additionalProperties ? [additionalProperties] : namedSchemas;
}

function getNamedPropertySchemas(
  { properties, patternProperties }: Record<string, unknown>,
  name: string
): unknown[] {
  const ownSchemas =
    isPlainObject(properties) && Object.hasOwn(properties, name) ? [properties[name]] : [];
  const patternSchemas = isPlainObject(patternProperties)
    ? Object.entries(patternProperties)
        .filter(([pattern]) => matchesPattern(pattern, name))
        .map(([, schema]) => schema)
    : [];
  return [...ownSchemas, ...patternSchemas];
}

// JSON Schema patterns use the `u` flag, but some, such as `^card\-`, are valid only without it.
// No check reports a pattern of a request body schema, so its secrets have to be found anyway.
function matchesPattern(pattern: string, name: string): boolean {
  for (const flags of ['u', '']) {
    try {
      return new RegExp(pattern, flags).test(name);
    } catch {
      continue;
    }
  }
  return false;
}

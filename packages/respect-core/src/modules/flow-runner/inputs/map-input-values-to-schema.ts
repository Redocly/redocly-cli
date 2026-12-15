import { createAjv, toAjvSchema } from '@redocly/openapi-core';

import type { InputSchema } from '../../../types.js';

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
    removeAdditional: 'all',
    coerceTypes: true,
    // An invalid inputs schema stops the run with the place of the mistake.
    validateSchema: true,
    // Ajv stops on a discriminator that has no `const` or `enum` in its variants.
    discriminator: false,
  });

  // The Arazzo description is dereferenced, so a recursive schema holds a copy of itself.
  const validate = ajv.compile(toAjvSchema(schema));
  const result = { ...value };

  // Defaults, coercion, and removal of extra properties happen first, so only the problems the user has to fix are reported.
  if (!validate(result) && onInvalid) {
    onInvalid(ajv.errorsText(validate.errors, { dataVar: 'inputs' }));
  }

  return result;
}

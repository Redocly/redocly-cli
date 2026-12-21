import type { AnySchema } from '@redocly/ajv/dist/2020.js';
import {
  createAjv,
  isPlainObject,
  toAjvSchema,
  type AjvDialect,
  type AjvInstance,
  type AjvOptions,
  type AjvValidateFunction,
} from '@redocly/openapi-core';

import type { SchemaValidationError } from '../types/index.js';

export type ValidationTarget = 'request' | 'response';

export class SchemaValidator {
  private readonly ajv: AjvInstance;
  private readonly fallbackAjv: AjvInstance;
  private readonly objectSchemaCaches = {
    none: new WeakMap<object, AjvValidateFunction>(),
    request: new WeakMap<object, AjvValidateFunction>(),
    response: new WeakMap<object, AjvValidateFunction>(),
  };
  private readonly scalarSchemaCache = new Map<string, AjvValidateFunction>();

  public constructor(dialect: AjvDialect, options?: { coerceTypes?: boolean }) {
    // The shared options stay as they are, so a value has the same result here, in the lint rules, and in Respect.
    // A parameter value is a string, so it is coerced to the type in its schema, for example `10` to an integer.
    const ajvOptions: AjvOptions = options?.coerceTypes ? { coerceTypes: 'array' } : {};

    this.ajv = createAjv(dialect, ajvOptions);
    // Ajv rejects loosely defined discriminators at compile time (for example
    // when the tag property has no `const`/`enum` or is not required); such
    // schemas fall back to being validated against every oneOf branch.
    this.fallbackAjv = createAjv(dialect, { ...ajvOptions, discriminator: false });
  }

  public validate(
    schema: unknown,
    value: unknown,
    target?: ValidationTarget
  ): { valid: boolean; errors: SchemaValidationError[] } {
    if (schema === undefined) {
      return { valid: true, errors: [] };
    }

    let validate: AjvValidateFunction;

    try {
      validate = this.getOrCompileValidator(schema, target);
    } catch (error) {
      return {
        valid: false,
        errors: [
          {
            message: `Schema compilation failed: ${(error as Error).message}`,
          },
        ],
      };
    }

    const valid = Boolean(validate(value));
    const errors: SchemaValidationError[] = validate.errors ?? [];
    return { valid, errors };
  }

  private getOrCompileValidator(schema: unknown, target?: ValidationTarget): AjvValidateFunction {
    if (isPlainObject(schema)) {
      const cache = this.objectSchemaCaches[target ?? 'none'];
      const cached = cache.get(schema);
      if (cached) {
        return cached;
      }

      const compiled = this.compileSchema(toAjvSchema(schema, { target }));
      cache.set(schema, compiled);
      return compiled;
    }

    const cacheKey = `${target ?? 'none'}:${JSON.stringify(schema)}`;
    const cached = this.scalarSchemaCache.get(cacheKey);
    if (cached) {
      return cached;
    }

    const compiled = this.compileSchema(schema as AnySchema);
    this.scalarSchemaCache.set(cacheKey, compiled);
    return compiled;
  }

  private compileSchema(schema: AnySchema): AjvValidateFunction {
    try {
      return this.ajv.compile(schema);
    } catch {
      return this.fallbackAjv.compile(schema);
    }
  }
}

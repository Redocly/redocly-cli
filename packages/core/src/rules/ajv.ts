import type {
  ErrorObject,
  ValidateFunction,
  Context as AjvContext,
} from '@redocly/ajv/dist/2020.js';

import { escapePointerFragment, isRef, isRefWithSiblings, type Location } from '../ref-utils.js';
import type { Oas3Schema, Oas3_1Schema } from '../typings/openapi.js';
import {
  createAjv,
  getAjvDialect,
  type AjvDialect,
  type AjvInstance,
} from '../utils/create-ajv.js';
import { isPlainObject } from '../utils/is-plain-object.js';
import type { ResolveFn, UserContext } from '../walk.js';

// Ajv does not validate these keywords, so schemas that differ only in them share one compiled validator.
const ANNOTATION_KEYWORDS = [
  'title',
  'description',
  'example',
  'examples',
  'default',
  'deprecated',
];

function getSchemaIdKey(dialect: AjvDialect) {
  return dialect === 'draft4' ? 'id' : '$id';
}

export class AjvValidator {
  private instances: Partial<Record<AjvDialect, AjvInstance>> = {};
  private sharedValidators = new Map<string, ValidateFunction>();
  private schemasWithId = new Map<string, Oas3_1Schema>();

  validate(
    data: unknown,
    schema: Oas3Schema | Oas3_1Schema,
    options: {
      schemaLoc: Location;
      instancePath: string;
      resolve: ResolveFn;
      allowAdditionalProperties: boolean;
      ajvContext?: AjvContext;
      specVersion: UserContext['specVersion'];
    }
  ): { valid: boolean; errors: (ErrorObject & { suggest?: string[] })[] } {
    const { schemaLoc, instancePath, resolve, allowAdditionalProperties, ajvContext, specVersion } =
      options;

    const dialect = getAjvDialect(specVersion);
    const validate = this.getValidator(
      schema,
      schemaLoc,
      resolve,
      allowAdditionalProperties,
      dialect
    );
    if (!validate) return { valid: true, errors: [] }; // unresolved refs are reported

    const dataCxt = {
      instancePath,
      parentData: { fake: {} },
      parentDataProperty: 'fake',
      rootData: {},
      dynamicAnchors: {},
    };
    const valid = validate.call(ajvContext ?? {}, data, dataCxt);

    return {
      valid: !!valid,
      errors: (validate.errors || []).map(beatifyErrorMessage),
    };

    function beatifyErrorMessage(error: ErrorObject) {
      let message = error.message;
      const suggest: string[] | undefined =
        error.keyword === 'enum' ? error.params.allowedValues : undefined;
      if (suggest) {
        message += ` ${suggest.map((e) => `"${e}"`).join(', ')}`;
      }

      if (error.keyword === 'type') {
        message = `type ${message}`;
      }

      const relativePath = error.instancePath.substring(instancePath.length + 1);
      const propName = relativePath.substring(relativePath.lastIndexOf('/') + 1);
      if (propName) {
        message = `\`${propName}\` property ${message}`;
      }
      if (error.keyword === 'additionalProperties' || error.keyword === 'unevaluatedProperties') {
        const property = error.params.additionalProperty || error.params.unevaluatedProperty;
        message = `${message} \`${property}\``;
        error.instancePath += '/' + escapePointerFragment(property);
      }

      return {
        ...error,
        message,
        suggest,
      };
    }
  }

  private getAjv(resolve: ResolveFn, dialect: AjvDialect): AjvInstance {
    if (!this.instances[dialect]) {
      const schemaIdKey = getSchemaIdKey(dialect);

      this.instances[dialect] = createAjv(dialect, {
        schemaId: schemaIdKey,
        loadSchemaSync: (base: string, $ref: string, $id: string) => {
          const decodedBase = decodeURI(base.split('#')[0]);
          const resolvedRef = resolve({ $ref }, decodedBase);
          if (!resolvedRef || !resolvedRef.location) return false;

          return this.identifySchema(
            resolvedRef.node,
            resolvedRef.location,
            encodeURI(resolvedRef.location.source.absoluteRef) + '#' + $id,
            schemaIdKey
          );
        },
      });
    }
    return this.instances[dialect];
  }

  private getValidator(
    schema: Oas3Schema | Oas3_1Schema,
    loc: Location,
    resolve: ResolveFn,
    allowAdditionalProperties: boolean,
    dialect: AjvDialect
  ): ValidateFunction | undefined {
    const ajv = this.getAjv(resolve, dialect);

    // Every plain `$ref` to a schema shares the validator of its target.
    if (isRef(schema) && !isRefWithSiblings(schema)) {
      const resolved = resolve<Oas3Schema | Oas3_1Schema>(schema, loc.refBase);
      if (resolved.location && isPlainObject(resolved.node)) {
        schema = resolved.node;
        loc = resolved.location;
      }
    }

    // A missing schema goes to the location path below, which accepts any value.
    const shape = isPlainObject(schema) ? getSchemaShape(schema, dialect) : undefined;
    if (shape) {
      const sharedValidator = this.sharedValidators.get(shape);
      if (sharedValidator) {
        return sharedValidator;
      }
      ajv.setDefaultUnevaluatedProperties(allowAdditionalProperties);
      const validate: ValidateFunction = ajv.compile(schema);
      this.sharedValidators.set(shape, validate);
      return validate;
    }

    const $id = encodeURI(loc.absolutePointer);
    const schemaIdKey = getSchemaIdKey(dialect);

    if (!ajv.getSchema($id)) {
      ajv.setDefaultUnevaluatedProperties(allowAdditionalProperties);
      ajv.addSchema(this.identifySchema(schema, loc, $id, schemaIdKey), $id);
    }

    return ajv.getSchema($id);
  }

  // Ajv accepts an `$id` only once, so it gets a schema with an `$id` as one object,
  // under the URI by which the resolver knows the schema.
  private identifySchema(
    schema: Oas3Schema | Oas3_1Schema | undefined,
    location: Location,
    id: string,
    schemaIdKey: string
  ) {
    if (
      schemaIdKey !== '$id' ||
      !isPlainObject(schema) ||
      typeof schema.$id !== 'string' ||
      location.schemaId === undefined
    ) {
      return { [schemaIdKey]: id, ...schema };
    }
    const schemaId = encodeURI(location.schemaId);
    const schemaWithId = this.schemasWithId.get(schemaId) ?? { ...schema, $id: schemaId };
    this.schemasWithId.set(schemaId, schemaWithId);
    return schemaWithId;
  }
}

function getSchemaShape(schema: Oas3Schema | Oas3_1Schema, dialect: AjvDialect) {
  const keywords: Record<string, unknown> = { ...schema };
  for (const keyword of ANNOTATION_KEYWORDS) {
    delete keywords[keyword];
  }
  const shape = JSON.stringify(keywords);
  // A schema with a `$ref` or an `$id` is compiled under its own identifier.
  if (shape.includes('"$ref"') || shape.includes('"$id"')) {
    return undefined;
  }
  return `${dialect}:${shape}`;
}

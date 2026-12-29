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
import { effectiveRefTarget } from '../utils/effective-ref-target.js';
import { isPlainObject } from '../utils/is-plain-object.js';
import { SCHEMA_KEYWORDS, SCHEMA_MAP_KEYWORDS } from '../utils/to-ajv-schema.js';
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
  private uniqueIds = new Map<string, string>();
  private filesByUniqueId = new Map<string, string>();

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
          const file = this.filesByUniqueId.get(base) ?? decodeURI(base.split('#')[0]);
          const resolvedRef = resolve({ $ref }, file);
          if (!resolvedRef || !resolvedRef.location) return false;

          const target = effectiveRefTarget(resolvedRef);
          return {
            [schemaIdKey]: encodeURI(target.location.source.absoluteRef) + '#' + $id,
            ...this.replaceIdentifiers(target.node, schemaIdKey, target.location),
          };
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
    const schemaIdKey = getSchemaIdKey(dialect);

    // Every plain `$ref` to a schema shares the validator of its target.
    if (isRef(schema) && !isRefWithSiblings(schema)) {
      const resolved = resolve<Oas3Schema | Oas3_1Schema>(schema, loc.source.absoluteRef);
      if (resolved.location) {
        const target = effectiveRefTarget(resolved);
        if (isPlainObject<Oas3Schema | Oas3_1Schema>(target.node)) {
          schema = target.node;
          loc = target.location;
        }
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
      const validate: ValidateFunction = ajv.compile(
        this.replaceIdentifiers(schema, schemaIdKey, loc)
      );
      this.sharedValidators.set(shape, validate);
      return validate;
    }

    const $id = encodeURI(loc.absolutePointer);

    if (!ajv.getSchema($id)) {
      ajv.setDefaultUnevaluatedProperties(allowAdditionalProperties);
      ajv.addSchema(
        {
          [schemaIdKey]: $id,
          ...this.replaceIdentifiers(schema, schemaIdKey, loc),
        },
        $id
      );
    }

    return ajv.getSchema($id);
  }

  // Ajv resolves a `$ref` against the closest `$id`, but Redocly CLI resolves it against the file that contains it.
  // So the `$id` of the schema itself is left out, and an `$id` inside it becomes a unique one that `loadSchemaSync`
  // maps to the file. A unique `$id` keeps a `$dynamicAnchor` apart from the same one in another schema.
  // The unique `$id` belongs to the location of the schema, so a schema that is loaded again gets the same one.
  // With a new one every time, a recursive schema would be loaded without end.
  // An `$anchor` is left out too: the resolver finds it, and Ajv accepts it twice only under different `$id`s.
  // Only the keywords that hold schemas are followed, so a value such as a discriminator mapping stays as it is.
  private replaceIdentifiers(
    schema: unknown,
    schemaIdKey: string,
    location: Location,
    isNested = false
  ): Record<string, unknown> {
    const replace = (value: unknown, valueLocation: Location): unknown =>
      isPlainObject(value)
        ? this.replaceIdentifiers(value, schemaIdKey, valueLocation, true)
        : value;

    return Object.fromEntries(
      Object.entries(schema ?? {})
        .filter(([keyword]) => keyword !== '$anchor' && (keyword !== schemaIdKey || isNested))
        .map(([keyword, value]) => {
          const keywordLocation = location.child(keyword);

          if (keyword === schemaIdKey && typeof value === 'string') {
            const uniqueId =
              this.uniqueIds.get(location.absolutePointer) ?? `redocly://${this.uniqueIds.size}/`;
            this.uniqueIds.set(location.absolutePointer, uniqueId);
            this.filesByUniqueId.set(uniqueId, location.source.absoluteRef);
            return [keyword, uniqueId];
          }
          if (SCHEMA_MAP_KEYWORDS.has(keyword) && isPlainObject(value)) {
            return [
              keyword,
              Object.fromEntries(
                Object.entries(value).map(([name, item]) => [
                  name,
                  replace(item, keywordLocation.child(name)),
                ])
              ),
            ];
          }
          if (SCHEMA_KEYWORDS.has(keyword)) {
            return [
              keyword,
              Array.isArray(value)
                ? value.map((item, index) => replace(item, keywordLocation.child(index)))
                : replace(value, keywordLocation),
            ];
          }
          return [keyword, value];
        })
    );
  }
}

function getSchemaShape(schema: Oas3Schema | Oas3_1Schema, dialect: AjvDialect) {
  const keywords: Record<string, unknown> = { ...schema };
  for (const keyword of ANNOTATION_KEYWORDS) {
    delete keywords[keyword];
  }
  const shape = JSON.stringify(keywords);
  if (shape.includes('"$ref"')) {
    return undefined;
  }
  return `${dialect}:${shape}`;
}

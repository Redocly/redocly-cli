// For internal usage only

import { Ajv2020 } from '@redocly/ajv/dist/2020.js';
import type { JSONSchema } from 'json-schema-to-ts';

import { matchesJsonSchemaType } from '../rules/utils.js';
import type { Oas3Schema } from '../typings/openapi.js';
import { isNotEmptyObject } from '../utils/is-not-empty-object.js';
import { isPlainObject } from '../utils/is-plain-object.js';
import type { NodeType, PropType, ResolveTypeFn } from './index.js';

// TODO: reuse RedoclyConfigJSONSchema from redocly-config package
type ExtendedJSONSchema = JSONSchema & {
  nodeTypeName?: string;
  documentationLink?: string;
  deprecated?: boolean;
  replacement?: string;
};

let ajv: Ajv2020 | undefined;

function getAjv(): Ajv2020 {
  if (!ajv) {
    ajv = new Ajv2020({
      strictSchema: false,
      allowUnionTypes: true,
      useDefaults: true,
      allErrors: true,
      discriminator: true,
      strictTypes: false,
      verbose: true,
      // The node types do not check `format`, so the choice of a oneOf branch ignores it too.
      validateFormats: false,
    });
  }
  return ajv;
}

function findOneOf(
  schemaOneOf: ExtendedJSONSchema[],
  oneOfs: (PropType | ResolveTypeFn)[]
): ResolveTypeFn {
  if (oneOfs.some((option) => typeof option === 'function')) {
    throw new Error('Unexpected oneOf inside oneOf.');
  }

  return (value: unknown) => {
    let index = schemaOneOf.findIndex((option) => getAjv().validate(option, value));
    if (index === -1) {
      // No branch accepts the value. The branch of the same type lets the report name the
      // wrong part of the value.
      index = schemaOneOf.findIndex(
        (option) =>
          typeof option !== 'boolean' &&
          typeof option.type === 'string' &&
          matchesJsonSchemaType(value, option.type, false)
      );
    }
    if (index === -1) {
      index = 0;
    }
    return oneOfs[index] as PropType;
  };
}

function transformJSONSchemaToNodeType(
  propertyName: string,
  schema: ExtendedJSONSchema,
  ctx: Record<string, NodeType>
): PropType | ResolveTypeFn {
  if (!schema || typeof schema === 'boolean') {
    throw new Error(`Unexpected schema in ${propertyName}.`);
  }

  if (schema instanceof Array) {
    throw new Error(`Unexpected array schema in ${propertyName}. Try using oneOf instead.`);
  }

  if (schema.type === 'null') {
    throw new Error(`Unexpected null schema type in ${propertyName} schema.`);
  }

  if (schema.type instanceof Array) {
    throw new Error(
      `Unexpected array schema type in ${propertyName} schema. Try using oneOf instead.`
    );
  }

  if (
    schema.type === 'string' ||
    schema.type === 'number' ||
    schema.type === 'integer' ||
    schema.type === 'boolean'
  ) {
    const { default: _, format: _format, ...rest } = schema;
    return rest as PropType;
  }

  if (schema.type === 'object' && !schema.properties && !schema.oneOf) {
    if (schema.additionalProperties === undefined || schema.additionalProperties === true) {
      return { type: 'object' };
    } else if (schema.additionalProperties === false) {
      return { type: 'object', properties: {} };
    }
  }

  if (schema.allOf) {
    throw new Error(`Unexpected allOf in ${propertyName}.`);
  }

  if (schema.anyOf) {
    throw new Error(`Unexpected anyOf in ${propertyName}.`);
  }

  if (
    isPlainObject(schema.properties) ||
    isPlainObject(schema.additionalProperties) ||
    (isPlainObject(schema.items) &&
      (isPlainObject(schema.items.properties) ||
        isPlainObject(schema.items.additionalProperties) ||
        schema.items.oneOf)) // exclude scalar array types
  ) {
    return extractNodeToContext(propertyName, schema, ctx);
  }

  if (schema.oneOf) {
    if ((schema as Oas3Schema).discriminator) {
      const discriminatedPropertyName = (schema as Oas3Schema).discriminator?.propertyName;
      if (!discriminatedPropertyName) {
        throw new Error(`Unexpected discriminator without a propertyName in ${propertyName}.`);
      }

      // Map discriminator values to their actual type names
      const discriminatorMapping: Record<string, string> = {};

      const oneOfs = schema.oneOf.map((option, i) => {
        if (typeof option === 'boolean') {
          throw new Error(
            `Unexpected boolean schema in ${propertyName} at position ${i} in oneOf.`
          );
        }
        const discriminatedProperty = option?.properties?.[discriminatedPropertyName];
        if (!discriminatedProperty || typeof discriminatedProperty === 'boolean') {
          throw new Error(
            `Unexpected property '${discriminatedProperty}' schema in ${propertyName} at position ${i} in oneOf.`
          );
        }

        const discriminatorValue = discriminatedProperty.const as string;
        const actualTypeName = transformJSONSchemaToNodeType(discriminatorValue, option, ctx);

        // Store mapping from discriminator value to actual type name
        if (typeof actualTypeName === 'string') {
          discriminatorMapping[discriminatorValue] = actualTypeName;
        }

        return actualTypeName;
      });

      //TODO: investigate why this function doesn't invoke inside the current function scope
      return (value: unknown, key: string) => {
        if (isPlainObject(value)) {
          const discriminatedTypeName = value[discriminatedPropertyName];
          if (typeof discriminatedTypeName === 'string') {
            const actualTypeName = discriminatorMapping[discriminatedTypeName];

            if (actualTypeName && ctx[actualTypeName]) {
              return actualTypeName;
            }
          }
        }
        return findOneOf(schema.oneOf as ExtendedJSONSchema[], oneOfs)(value, key);
      };
    } else {
      const oneOfs = schema.oneOf.map((option, i) =>
        transformJSONSchemaToNodeType(propertyName + '_' + i, option, ctx)
      );
      return findOneOf(schema.oneOf as ExtendedJSONSchema[], oneOfs);
    }
  }

  return schema as PropType;
}

function extractNodeToContext(
  propertyName: string,
  schema: ExtendedJSONSchema,
  ctx: Record<string, NodeType>
): string {
  if (!schema || typeof schema === 'boolean') {
    throw new Error(`Unexpected schema in ${propertyName}.`);
  }

  if (schema instanceof Array) {
    throw new Error(`Unexpected array schema in ${propertyName}. Try using oneOf instead.`);
  }

  if (schema.type === 'null') {
    throw new Error(`Unexpected null schema type in ${propertyName} schema.`);
  }

  if (schema.type instanceof Array) {
    throw new Error(
      `Unexpected array schema type in ${propertyName} schema. Try using oneOf instead.`
    );
  }

  // Use nodeTypeName from schema if provided, otherwise use propertyName
  const nodeTypeName = schema.nodeTypeName ?? propertyName;

  const properties: Record<string, PropType | ResolveTypeFn> = {};
  const deprecatedProperties: NodeType['deprecatedProperties'] = {};
  for (const [name, property] of Object.entries(schema.properties || {})) {
    properties[name] = transformJSONSchemaToNodeType(nodeTypeName + '.' + name, property, ctx);
    const { deprecated, replacement } = property as ExtendedJSONSchema;
    if (deprecated) deprecatedProperties[name] = { replacement };
  }

  let additionalProperties;
  if (isPlainObject(schema.additionalProperties)) {
    additionalProperties = transformJSONSchemaToNodeType(
      propertyName + '_additionalProperties',
      schema.additionalProperties,
      ctx
    );
  }
  if (schema.additionalProperties === true) {
    additionalProperties = {};
  }

  let items;
  if (
    isPlainObject(schema.items) &&
    (isPlainObject(schema.items.properties) ||
      isPlainObject(schema.items.additionalProperties) ||
      schema.items.oneOf) // exclude scalar array types
  ) {
    items = transformJSONSchemaToNodeType(propertyName + '_items', schema.items, ctx);
  }

  let required = schema.required as NodeType['required'];
  // Translate required in oneOfs into a ResolveTypeFn.
  if (schema.oneOf && schema.oneOf.every((option) => !!(option as Oas3Schema).required)) {
    required = (value): string[] => {
      const requiredList: string[][] = schema.oneOf!.map((option) => [
        ...(schema.required || []),
        ...(option as Oas3Schema).required!,
      ]);

      let index = requiredList.findIndex((r) =>
        r.every((requiredProp) => value[requiredProp] !== undefined)
      );
      if (index === -1) {
        index = 0;
      }

      return requiredList[index];
    };
  }

  ctx[nodeTypeName] = {
    properties,
    additionalProperties,
    items,
    required,
    description: schema.description,
    documentationLink: schema.documentationLink,
    deprecatedProperties: isNotEmptyObject(deprecatedProperties) ? deprecatedProperties : undefined,
  };
  return nodeTypeName;
}

export function getNodeTypesFromJSONSchema(
  schemaName: string,
  entrySchema: ExtendedJSONSchema
): {
  ctx: Record<string, NodeType>;
  discriminatorResolver?: ResolveTypeFn;
} {
  const ctx: Record<string, NodeType> = {};
  //TODO: fix this function to return discriminator resolvers in all NodeTypes that are returned in ctx. Currently it only only returns one discriminatorResolver for all types.
  const discriminatorResolver = transformJSONSchemaToNodeType(schemaName, entrySchema, ctx);
  return {
    ctx,
    discriminatorResolver:
      typeof discriminatorResolver === 'function' ? discriminatorResolver : undefined,
  };
}

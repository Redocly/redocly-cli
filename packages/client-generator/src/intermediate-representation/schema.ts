import {
  isRef,
  isRefWithSiblings,
  parsePointer,
  type OasRef,
  type Oas3Schema,
  type Oas3_1Schema,
  type Referenced,
  type ResolveResult,
} from '@redocly/openapi-core';

import { reportFinding } from '../findings.js';
import type {
  DiscriminatorModel,
  NamedSchemaModel,
  PropertyModel,
  ScalarKind,
  SchemaMetadata,
  SchemaModel,
} from './model.js';

export type SchemaNode = Oas3Schema | Oas3_1Schema;

/** The model of every schema and of every `$ref` to a schema, by its node. */
export type SchemaModels = Map<SchemaNode | OasRef, SchemaModel>;

/** The model at a schema position. A missing or a boolean schema is `unknown`. */
export function modelOf(
  models: SchemaModels,
  slot: Referenced<SchemaNode> | boolean | undefined
): SchemaModel {
  if (slot === undefined || typeof slot === 'boolean') return { kind: 'unknown' };
  const model = models.get(slot) ?? { kind: 'unknown' };
  // Keywords that only annotate a reference leave it as it is.
  return isRef(slot) && model.kind === 'ref' ? { kind: 'ref', name: model.name } : model;
}

/**
 * The model of a schema. `models` already holds the models of the schemas inside it.
 * A keyword that the model cannot hold is reported.
 */
export function shapeSchema(
  schema: SchemaNode,
  models: SchemaModels,
  pointer: string,
  refSiblingsApply: boolean
): SchemaModel {
  if (schema.oneOf ?? schema.anyOf) return shapeUnion(schema, models);
  if (schema.allOf) {
    const members = schema.allOf.map((member) => modelOf(models, member));
    return shapeIntersection(schema, members, shapeProperties(schema, models, refSiblingsApply));
  }

  const { type } = schema;
  // OpenAPI 3.1 nullable: `type: ['string', 'null']`.
  if (Array.isArray(type)) {
    const members = type
      .filter((name) => name !== 'null')
      .map((name) => {
        const member = { ...schema, type: name };
        // The `null` type already makes the schema nullable, so `null` leaves the `enum`.
        if (Array.isArray(member.enum)) {
          const values = member.enum.filter((value) => value !== null);
          member.enum = values.length > 0 ? values : undefined;
        }
        return shapeSchema(member, models, pointer, refSiblingsApply);
      });
    if (type.includes('null')) members.push({ kind: 'null' });
    if (members.length === 1) return members[0];
    return { kind: 'union', members, ...annotationsOf(schema) };
  }
  // OpenAPI 3.0 nullable.
  if ('nullable' in schema && schema.nullable) {
    const base = shapeSchema({ ...schema, nullable: undefined }, models, pointer, refSiblingsApply);
    return { kind: 'union', members: [base, { kind: 'null' }], description: schema.description };
  }

  const annotations = annotationsOf(schema);
  if ('const' in schema && schema.const !== undefined) {
    if (schema.const === null) return { kind: 'null', ...annotations };
    if (isLiteralValue(schema.const)) {
      return { kind: 'literal', value: schema.const, ...annotations };
    }
    reportUntypedValue('const', pointer);
    return { kind: 'unknown', ...annotations };
  }
  if (schema.enum) return shapeEnum(schema, schema.enum, pointer);
  if (type === 'null') return { kind: 'null', ...annotations };
  if (type === 'array') {
    return { kind: 'array', items: modelOf(models, schema.items), ...annotations };
  }
  if (type === 'object' || schema.properties || schema.additionalProperties) {
    const properties = shapeProperties(schema, models, refSiblingsApply);
    // An object without properties is a record, unless `additionalProperties` is `false`.
    if (properties.length === 0 && schema.additionalProperties !== false) {
      const value = modelOf(models, schema.additionalProperties);
      return { kind: 'record', value, ...annotations };
    }
    return { kind: 'object', properties, ...annotations };
  }
  if (type === 'string' || type === 'number' || type === 'integer' || type === 'boolean') {
    return { kind: 'scalar', scalar: type, ...annotations };
  }
  return { kind: 'unknown', ...annotations };
}

/**
 * The model of a `$ref` to a schema, once the walker has left its target. From 3.1 on, the
 * keywords beside the `$ref` apply, so the schema is the `allOf` of its target and those
 * keywords. In 3.0 the `$ref` replaces the whole schema, and Swagger 2 arrives here
 * converted to 3.0.
 */
export function shapeReference(
  reference: OasRef,
  target: ResolveResult<SchemaNode | boolean>,
  models: SchemaModels,
  refSiblingsApply: boolean
): SchemaModel {
  // The type of a reference does not declare the keywords beside the `$ref`.
  const siblings: Oas3_1Schema = reference;
  const targetModel = shapeReferenceTarget(reference, target, models);
  if (!refSiblingsApply || !isRefWithSiblings(reference)) return targetModel;

  const { oneOf, anyOf, discriminator, allOf = [] } = siblings;
  const union = oneOf || anyOf ? [shapeUnion({ oneOf, anyOf, discriminator }, models)] : [];
  const members = [targetModel, ...union, ...allOf.map((member) => modelOf(models, member))];
  return shapeIntersection(siblings, members, shapeProperties(siblings, models, refSiblingsApply));
}

/**
 * A `ref` model when the reference names a `components.schemas` entry or ends at one, and
 * the model of the target otherwise. The reference itself is read first: one to an entry
 * that is itself a `$ref` keeps the name of that entry.
 */
function shapeReferenceTarget(
  reference: OasRef,
  target: ResolveResult<SchemaNode | boolean>,
  models: SchemaModels
): SchemaModel {
  const name =
    componentSchemaName(reference.$ref) ??
    (target.location && componentSchemaName(target.location.pointer));
  if (name !== undefined) return { kind: 'ref', name };
  if (target.node === undefined || typeof target.node === 'boolean') return { kind: 'unknown' };

  const model = models.get(target.node);
  if (model) return model;
  // The walker has not left the target yet, so the target contains this reference.
  reportFinding({
    kind: 'description-ignored',
    message: `the schema at ${target.location.pointer} contains itself, which only a schema in components.schemas can do, so the generated type is unknown there. Move the schema to components.schemas.`,
    operations: [],
  });
  return { kind: 'unknown' };
}

/** The name of the `components.schemas` entry a pointer names, or `undefined` for any other one. */
function componentSchemaName(pointer: string): string | undefined {
  const [fragment, section, kind, name, ...rest] = parsePointer(pointer);
  const namesComponentSchema =
    fragment === '#' && section === 'components' && kind === 'schemas' && rest.length === 0;
  return namesComponentSchema ? name : undefined;
}

/** The `components.schemas` entries as models, in their order. */
export function shapeNamedSchemas(
  namedSchemas: Record<string, Referenced<SchemaNode>>,
  models: SchemaModels
): NamedSchemaModel[] {
  return Object.entries(namedSchemas).map(([name, entry]) => {
    const schema = namedModel(entry, namedSchemas, models, new Set());
    return { name, schema, description: isRef(entry) ? schema.description : entry.description };
  });
}

/**
 * The model of a `components.schemas` entry. An entry that only points at another one is a
 * copy of it, so that it stays a type of its own, with the description and the metadata
 * written beside its `$ref`. `visited` stops a chain of such entries that loops.
 */
function namedModel(
  entry: Referenced<SchemaNode> | undefined,
  namedSchemas: Record<string, Referenced<SchemaNode>>,
  models: SchemaModels,
  visited: Set<string>
): SchemaModel {
  const model = (entry && models.get(entry)) ?? { kind: 'unknown' };
  if (!isRef(entry) || model.kind !== 'ref' || visited.has(model.name)) return model;

  visited.add(model.name);
  const copy = namedModel(namedSchemas[model.name], namedSchemas, models, visited);
  const metadata = mergeMetadata(copy.metadata, model.metadata);
  return {
    ...copy,
    description: model.description ?? copy.description,
    ...(metadata ? { metadata } : {}),
  };
}

/** A `oneOf` or an `anyOf`. */
function shapeUnion(schema: SchemaNode, models: SchemaModels): SchemaModel {
  const slots = schema.oneOf ?? schema.anyOf ?? [];
  const allMembers = slots.map((member) => modelOf(models, member));
  const members = dropRedundantUnknown(allMembers);
  // A union that lost `unknown` members and has one member left is that member.
  if (members.length === 1 && members.length < allMembers.length) {
    return onlyMember(members[0], schema);
  }

  // A `$ref` member with keywords beside it is a type of its own.
  const composedMembers = slots.flatMap((member, index) =>
    isRef(member) && allMembers[index].kind !== 'ref' ? [componentSchemaName(member.$ref)] : []
  );
  const discriminator = buildDiscriminator(schema, slots, composedMembers);
  return { kind: 'union', members, discriminator, ...annotationsOf(schema) };
}

/** The members without the `unknown` ones, which would make the whole union `unknown`. */
function dropRedundantUnknown(members: SchemaModel[]): SchemaModel[] {
  const real = members.filter((member) => member.kind !== 'unknown');
  return real.length > 0 ? real : [{ kind: 'unknown' }];
}

/**
 * The discriminator of a union, or `undefined` when no member can be narrowed by it.
 * Without a `mapping`, the value of a member is the name of the schema it references.
 */
function buildDiscriminator(
  schema: SchemaNode,
  members: Array<Referenced<SchemaNode>>,
  composedMembers: Array<string | undefined>
): DiscriminatorModel | undefined {
  const { discriminator } = schema;
  if (!discriminator) return undefined;

  const mapping: DiscriminatorModel['mapping'] = [];
  if (discriminator.mapping) {
    // A mapping value is a schema name or a reference to the schema; both end in the name.
    for (const [value, target] of Object.entries(discriminator.mapping)) {
      mapping.push({ value, schemaName: parsePointer(target).at(-1) ?? target });
    }
  } else {
    for (const member of members) {
      const name = isRef(member) ? componentSchemaName(member.$ref) : undefined;
      if (name !== undefined) mapping.push({ value: name, schemaName: name });
    }
  }
  // A `$ref` member with keywords beside it is a type of its own, so no guard narrows the
  // union to its target.
  const narrowable = mapping.filter(({ schemaName }) => !composedMembers.includes(schemaName));
  if (narrowable.length === 0) return undefined;
  return { propertyName: discriminator.propertyName, mapping: narrowable };
}

/** An `allOf`. The properties declared beside it are one more member. */
function shapeIntersection(
  schema: SchemaNode,
  allOf: SchemaModel[],
  ownProperties: PropertyModel[]
): SchemaModel {
  const members: SchemaModel[] =
    ownProperties.length > 0 ? [{ kind: 'object', properties: ownProperties }, ...allOf] : allOf;
  if (members.length === 1) return onlyMember(members[0], schema);
  return { kind: 'intersection', members, ...annotationsOf(schema) };
}

/** The only member of a composition, with the description and the metadata of the schema around it. */
function onlyMember(member: SchemaModel, outer: SchemaNode): SchemaModel {
  return {
    ...member,
    description: member.description ?? outer.description,
    metadata: mergeMetadata(extractMetadata(outer), member.metadata),
  };
}

function shapeEnum(schema: SchemaNode, values: unknown[], pointer: string): SchemaModel {
  const annotations = annotationsOf(schema);
  // `null` among the values makes the enum nullable.
  const nonNullValues = values.filter((value) => value !== null);
  if (nonNullValues.length === 0) return { kind: 'null', ...annotations };
  if (!nonNullValues.every(isLiteralValue)) {
    reportUntypedValue('enum', pointer);
    return { kind: 'unknown', ...annotations };
  }

  const scalar = scalarOfEnum(nonNullValues, schema.type);
  // A boolean `enum` is a plain boolean. Only `const` gives a boolean literal.
  const base: SchemaModel =
    scalar === 'boolean'
      ? { kind: 'scalar', scalar: 'boolean', description: schema.description }
      : { kind: 'enum', values: nonNullValues, scalar, description: schema.description };
  if (nonNullValues.length < values.length) {
    return { kind: 'union', members: [base, { kind: 'null' }], ...annotations };
  }
  return { ...base, ...annotations };
}

function scalarOfEnum(
  values: Array<string | number | boolean>,
  declaredType: SchemaNode['type']
): ScalarKind {
  const valueTypes = new Set(values.map((value) => typeof value));
  if (valueTypes.size > 1) return 'string';
  // The values cannot tell an integer from a number, so the declared type decides.
  if (valueTypes.has('number')) return declaredType === 'integer' ? 'integer' : 'number';
  return valueTypes.has('boolean') ? 'boolean' : 'string';
}

function isLiteralValue(value: unknown): value is string | number | boolean {
  return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean';
}

function reportUntypedValue(keyword: 'const' | 'enum', pointer: string): void {
  reportFinding({
    kind: 'description-ignored',
    message: `the ${keyword} at ${pointer} holds a value that is not a string, a number, or a boolean, so the generated type is unknown.`,
    operations: [],
  });
}

function shapeProperties(
  schema: SchemaNode,
  models: SchemaModels,
  refSiblingsApply: boolean
): PropertyModel[] {
  const required = new Set(schema.required ?? []);
  return Object.entries(schema.properties ?? {}).map(([name, property]) => {
    // The type of a reference does not declare the keywords beside the `$ref`.
    const { readOnly, writeOnly, description }: SchemaNode = property;
    // In 3.0 a `readOnly` or a `writeOnly` beside a `$ref` does nothing, so it is reported.
    const ignored = isRef(property) && !refSiblingsApply;
    if (ignored && readOnly === true) reportIgnoredDirection(name, 'readOnly');
    if (ignored && writeOnly === true) reportIgnoredDirection(name, 'writeOnly');
    return {
      name,
      schema: modelOf(models, property),
      required: required.has(name),
      description,
      ...(readOnly === true && !ignored ? { readOnly: true } : {}),
      ...(writeOnly === true && !ignored ? { writeOnly: true } : {}),
    };
  });
}

function reportIgnoredDirection(property: string, keyword: 'readOnly' | 'writeOnly'): void {
  const direction = keyword === 'readOnly' ? 'request bodies' : 'responses';
  reportFinding({
    kind: 'description-ignored',
    message: `"${property}" declares ${keyword} beside a $ref, which OpenAPI 3.0 ignores — the property stays in ${direction}. Inline the schema, wrap the $ref in allOf, or move the description to OpenAPI 3.1.`,
    operations: [],
  });
}

function annotationsOf(schema: SchemaNode): Pick<SchemaModel, 'description' | 'metadata'> {
  const metadata = extractMetadata(schema);
  return { description: schema.description, ...(metadata ? { metadata } : {}) };
}

/** The validation and annotation keywords of a schema, or `undefined` when it has none. */
function extractMetadata(schema: SchemaNode): SchemaMetadata | undefined {
  const { minimum, maximum, exclusiveMinimum, exclusiveMaximum } = schema;
  const metadata: SchemaMetadata = {};

  // In 3.0 an exclusive bound is a flag beside `minimum` or `maximum`. It becomes the 3.1
  // form, where `exclusiveMinimum` and `exclusiveMaximum` are the bounds themselves.
  if (minimum !== undefined && exclusiveMinimum !== true) metadata.minimum = minimum;
  if (maximum !== undefined && exclusiveMaximum !== true) metadata.maximum = maximum;
  if (typeof exclusiveMinimum === 'number') metadata.exclusiveMinimum = exclusiveMinimum;
  else if (exclusiveMinimum === true && minimum !== undefined) metadata.exclusiveMinimum = minimum;
  if (typeof exclusiveMaximum === 'number') metadata.exclusiveMaximum = exclusiveMaximum;
  else if (exclusiveMaximum === true && maximum !== undefined) metadata.exclusiveMaximum = maximum;

  if (schema.multipleOf !== undefined) metadata.multipleOf = schema.multipleOf;
  if (schema.minLength !== undefined) metadata.minLength = schema.minLength;
  if (schema.maxLength !== undefined) metadata.maxLength = schema.maxLength;
  if (schema.pattern !== undefined) metadata.pattern = schema.pattern;
  if (schema.minItems !== undefined) metadata.minItems = schema.minItems;
  if (schema.maxItems !== undefined) metadata.maxItems = schema.maxItems;
  if (schema.uniqueItems === true) metadata.uniqueItems = true;
  if (schema.format !== undefined) metadata.format = schema.format;
  if (schema.deprecated === true) metadata.deprecated = true;

  // The 3.1 `examples` is a list, and its first entry stands for the schema.
  const examples = 'examples' in schema ? schema.examples : undefined;
  if (schema.example !== undefined) metadata.example = schema.example;
  else if (examples?.length) metadata.example = examples[0];
  if (schema.default !== undefined) metadata.default = schema.default;

  return Object.keys(metadata).length > 0 ? metadata : undefined;
}

/** The keywords of both, where `right` wins. */
export function mergeMetadata(
  left: SchemaMetadata | undefined,
  right: SchemaMetadata | undefined
): SchemaMetadata | undefined {
  if (!left) return right;
  if (!right) return left;
  return { ...left, ...right };
}

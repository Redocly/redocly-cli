import type { NamedSchemaModel, SchemaModel } from './model.js';

type RefSchema = Extract<SchemaModel, { kind: 'ref' }>;

/** Project request bodies without altering the named schemas used by responses. */
export function createRequestBodyProjector(
  namedSchemas: NamedSchemaModel[],
  byName: ReadonlyMap<string, SchemaModel>
): (schema: SchemaModel) => SchemaModel {
  const variants = new Map<string, string>();
  const usedNames = new Set(byName.keys());

  function projectRef(ref: RefSchema, unionMember = false): SchemaModel {
    const target = byName.get(ref.name);
    if (!target || !containsReadOnly(target, byName, new Set(), unionMember)) {
      return stripDirectional(ref, 'readOnly', byName);
    }

    let name = variants.get(ref.name);
    if (name) return { ...ref, name };

    const base = `${ref.name}Request`;
    name = base;
    let suffix = 2;
    while (usedNames.has(name)) name = `${base}${suffix++}`;
    usedNames.add(name);
    // Reserve the name before descending. Recursive refs must point to the request variant.
    variants.set(ref.name, name);
    namedSchemas.push({ name, schema: project(target) });
    return { ...ref, name };
  }

  function project(schema: SchemaModel): SchemaModel {
    return stripDirectional(schema, 'readOnly', byName, projectRef);
  }

  return project;
}

/**
 * Whether the request needs a named variant. Simple top-level omissions can still use
 * Omit<Name, Keys>, except in unions where the discriminator needs a named member.
 */
function containsReadOnly(
  schema: SchemaModel,
  byName: ReadonlyMap<string, SchemaModel>,
  visited: Set<string>,
  includeOwnProperties: boolean
): boolean {
  switch (schema.kind) {
    case 'ref': {
      const target = byName.get(schema.name);
      if (!target || visited.has(schema.name)) return false;
      visited.add(schema.name);
      return containsReadOnly(target, byName, visited, true);
    }
    case 'array':
      return containsReadOnly(schema.items, byName, visited, true);
    case 'record':
      return containsReadOnly(schema.value, byName, visited, true);
    case 'union':
      return schema.members.some((member) => containsReadOnly(member, byName, visited, true));
    case 'object':
      return schema.properties.some((property) =>
        property.readOnly
          ? includeOwnProperties
          : containsReadOnly(property.schema, byName, visited, true)
      );
    default:
      return false;
  }
}

/**
 * The schema without the properties that do not travel in a direction. OpenAPI says
 * `readOnly` properties are not sent in requests and `writeOnly` properties are not
 * returned in responses, so a create body should not demand `id` and a response should
 * not promise `password`. A body that `$ref`s a named schema becomes
 * `Omit<Name, …keys>` (keeping the named type); an inline object has those properties
 * filtered out. Inline arrays, maps, and objects are walked, so a list of `Name` or an
 * inline `{ data: Name }` wrapper is stripped too. Requests can project nested named
 * schemas and unions through `projectRef`.
 */
export function stripDirectional(
  schema: SchemaModel,
  flag: 'readOnly' | 'writeOnly',
  byName: ReadonlyMap<string, SchemaModel>,
  projectRef?: (ref: RefSchema, unionMember?: boolean) => SchemaModel
): SchemaModel {
  const strip = (child: SchemaModel) => stripDirectional(child, flag, byName, projectRef);
  if (schema.kind === 'ref') {
    if (projectRef) return projectRef(schema);
    const keys = collectFlaggedKeys(schema, flag, byName, new Set());
    return keys.length > 0 ? { kind: 'omit', base: schema.name, keys } : schema;
  }
  if (schema.kind === 'array') {
    return { ...schema, items: strip(schema.items) };
  }
  if (schema.kind === 'record') {
    return { ...schema, value: strip(schema.value) };
  }
  if (schema.kind === 'object') {
    const properties = schema.properties
      .filter((property) => !property[flag])
      .map((property) => ({
        ...property,
        schema: strip(property.schema),
      }));
    return { ...schema, properties };
  }
  if (schema.kind === 'union' && projectRef) {
    const renamed = new Map<string, string>();
    const members = schema.members.map((member) => {
      if (member.kind !== 'ref') return strip(member);
      const projected = projectRef(member, true);
      if (projected.kind === 'ref') renamed.set(member.name, projected.name);
      return projected;
    });
    const discriminator = schema.discriminator && {
      ...schema.discriminator,
      mapping: schema.discriminator.mapping.map((entry) => ({
        ...entry,
        schemaName: renamed.get(entry.schemaName) ?? entry.schemaName,
      })),
    };
    return { ...schema, members, discriminator };
  }
  return schema;
}

/**
 * The top-level property names of a schema that carry `flag`, descending through
 * `$ref`s and `allOf` (intersection) members — the shape entity schemas compose with.
 * A `visited` set guards against recursive refs. Order-preserving and deduped.
 */
function collectFlaggedKeys(
  schema: SchemaModel,
  flag: 'readOnly' | 'writeOnly',
  byName: ReadonlyMap<string, SchemaModel>,
  visited: Set<string>
): string[] {
  const keys: string[] = [];
  const visit = (node: SchemaModel): void => {
    if (node.kind === 'ref') {
      if (visited.has(node.name)) return;
      visited.add(node.name);
      const target = byName.get(node.name);
      if (target) visit(target);
    } else if (node.kind === 'object') {
      for (const property of node.properties)
        if (property[flag] && !keys.includes(property.name)) keys.push(property.name);
    } else if (node.kind === 'intersection') {
      for (const member of node.members) visit(member);
    }
  };
  visit(schema);
  return keys;
}

import type { SchemaModel } from './model.js';

/**
 * The schema without the properties that do not travel in a direction. OpenAPI says
 * `readOnly` properties are not sent in requests and `writeOnly` properties are not
 * returned in responses, so a create body should not demand `id` and a response should
 * not promise `password`. A body that `$ref`s a named schema becomes
 * `Omit<Name, …keys>` (keeping the named type); an inline object has those properties
 * filtered out. Inline arrays, maps, and objects are walked, so a list of `Name` or an
 * inline `{ data: Name }` wrapper is stripped too; a named schema is never walked into,
 * because its type is shared.
 */
export function stripDirectional(
  schema: SchemaModel,
  flag: 'readOnly' | 'writeOnly',
  byName: Map<string, SchemaModel>
): SchemaModel {
  if (schema.kind === 'ref') {
    const keys = collectFlaggedKeys(schema, flag, byName, new Set());
    return keys.length > 0 ? { kind: 'omit', base: schema.name, keys } : schema;
  }
  if (schema.kind === 'array') {
    return { ...schema, items: stripDirectional(schema.items, flag, byName) };
  }
  if (schema.kind === 'record') {
    return { ...schema, value: stripDirectional(schema.value, flag, byName) };
  }
  if (schema.kind === 'object') {
    const properties = schema.properties
      .filter((property) => !property[flag])
      .map((property) => ({
        ...property,
        schema: stripDirectional(property.schema, flag, byName),
      }));
    return { ...schema, properties };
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
  byName: Map<string, SchemaModel>,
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

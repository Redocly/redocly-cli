import { isPlainObject } from './is-plain-object.js';
import { isPropertyExcludedFromTarget, type MessageTarget } from './to-ajv-schema.js';

interface SchemaWalk {
  schema: unknown;
  target: MessageTarget;
  // the path of the schema in the value it describes
  path: string;
  paths: Set<string>;
  ancestors: Set<object>;
  // when false, only the properties of the schema itself are listed
  nested: boolean;
  // the schemas that led to a recursion
  recursiveSchemas: Set<object>;
}

interface ValueWalk {
  value: unknown;
  schema: unknown;
  target: MessageTarget;
  // the path of the value in the body
  path: string;
  paths: Set<string>;
  ancestors: Set<object>;
}

/**
 * Returns the path of every property that a dereferenced schema documents for a request or a response.
 * A path is relative to the value the schema describes, and `[]` marks the items of an array,
 * as in `items[].name`.
 * The `allOf`, `oneOf`, and `anyOf` branches add their properties under the same path, so a
 * property declared in several branches is listed once.
 * A recursive schema is followed until it repeats, and only where it first appears.
 */
export function getSchemaPropertyPaths(schema: unknown, target: MessageTarget): Set<string> {
  const paths = new Set<string>();
  collectSchemaPropertyPaths({
    schema,
    target,
    path: '',
    paths,
    ancestors: new Set(),
    nested: true,
    recursiveSchemas: new Set(),
  });
  return paths;
}

/**
 * Returns the names of the properties of a dereferenced schema itself, without the nested ones.
 * A form sends its fields flat, so these are the fields that a form can carry.
 */
export function getSchemaPropertyNames(schema: unknown, target: MessageTarget): Set<string> {
  const names = new Set<string>();
  collectSchemaPropertyPaths({
    schema,
    target,
    path: '',
    paths: names,
    ancestors: new Set(),
    nested: false,
    recursiveSchemas: new Set(),
  });
  return names;
}

/**
 * Returns the paths of the documented properties that a value carries, in the form of
 * `getSchemaPropertyPaths`.
 * Every `allOf`, `oneOf`, and `anyOf` branch is entered: only the properties present in the value
 * are listed, so a branch adds only a property the value really has.
 */
export function getValuePropertyPaths(
  value: unknown,
  schema: unknown,
  target: MessageTarget
): Set<string> {
  const paths = new Set<string>();
  collectValuePropertyPaths({ value, schema, target, path: '', paths, ancestors: new Set() });
  return paths;
}

// Returns whether the walk met a recursion in the schema or below it.
function collectSchemaPropertyPaths(walk: SchemaWalk): boolean {
  const { schema, target, path, paths, ancestors, nested, recursiveSchemas } = walk;
  if (!isPlainObject(schema)) {
    return false;
  }
  // A dereferenced recursive schema is circular, so the walk stops when it meets an ancestor.
  if (ancestors.has(schema)) {
    return true;
  }
  // Schemas that reference each other multiply their paths with every place they are used in.
  // So a schema that leads to a recursion is walked in full once: where it appears again,
  // only its own properties are listed.
  let isRecursive = recursiveSchemas.has(schema);
  const followNested = nested && !isRecursive;
  const collect = (childSchema: unknown, childPath: string) => {
    const isChildRecursive = collectSchemaPropertyPaths({
      ...walk,
      schema: childSchema,
      path: childPath,
      nested: followNested,
    });
    isRecursive ||= isChildRecursive;
  };
  ancestors.add(schema);

  for (const branches of [schema.allOf, schema.oneOf, schema.anyOf]) {
    if (Array.isArray(branches)) {
      for (const branch of branches) {
        collect(branch, path);
      }
    }
  }

  if (isPlainObject(schema.properties)) {
    for (const [name, propertySchema] of Object.entries(schema.properties)) {
      if (isPropertyExcludedFromTarget(propertySchema, target)) {
        continue;
      }
      const propertyPath = path ? `${path}.${name}` : name;
      paths.add(propertyPath);
      if (followNested) {
        collect(propertySchema, propertyPath);
      }
    }
  }

  if (followNested && isPlainObject(schema.items)) {
    collect(schema.items, `${path}[]`);
  }

  ancestors.delete(schema);
  if (isRecursive) {
    recursiveSchemas.add(schema);
  }

  return isRecursive;
}

function collectValuePropertyPaths(walk: ValueWalk): void {
  const { value, schema, target, path, paths, ancestors } = walk;
  if (!isPlainObject(schema) || ancestors.has(schema)) {
    return;
  }
  ancestors.add(schema);

  for (const branches of [schema.allOf, schema.oneOf, schema.anyOf]) {
    if (Array.isArray(branches)) {
      for (const branch of branches) {
        collectValuePropertyPaths({ ...walk, schema: branch });
      }
    }
  }

  if (isPlainObject(schema.properties) && isPlainObject(value)) {
    for (const [name, propertySchema] of Object.entries(schema.properties)) {
      if (value[name] === undefined || isPropertyExcludedFromTarget(propertySchema, target)) {
        continue;
      }
      const propertyPath = path ? `${path}.${name}` : name;
      paths.add(propertyPath);
      collectValuePropertyPaths({
        ...walk,
        value: value[name],
        schema: propertySchema,
        path: propertyPath,
      });
    }
  }

  if (isPlainObject(schema.items) && Array.isArray(value)) {
    for (const element of value) {
      collectValuePropertyPaths({
        ...walk,
        value: element,
        schema: schema.items,
        path: `${path}[]`,
      });
    }
  }

  ancestors.delete(schema);
}

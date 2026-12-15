// Language-neutral schema helpers: the cross-language variance points (allOf,
// discriminators, nullability, enums) exposed as pure functions over the IR, so
// a generator in ANY output language never re-implements schema semantics.

import type {
  ApiModel,
  NamedSchemaModel,
  PropertyModel,
  SchemaModel,
} from '../intermediate-representation/model.js';
import { reservedModuleNames } from '../reserved-names.js';
import { casing, uniqueIdentifiers } from './naming.js';

// Runtime, typing, and client symbols declared by the nominal SDK generators (Python, Go,
// Java, PHP) outside the TypeScript module-scope reserved set.
const SDK_RUNTIME_TYPE_NAMES = [
  'APIError',
  'Annotated',
  'Any',
  'ApiTimeoutError',
  'AsyncClient',
  'AsyncIterator',
  'AsyncPageCall',
  'Auth',
  'Awaitable',
  'BaseException',
  'BaseModel',
  'BasicAuth',
  'Callable',
  'ClassVar',
  'Client',
  'Config',
  'ConfigDict',
  'DISCRIMINATORS',
  'Dict',
  'E',
  'Enum',
  'Exception',
  'Field',
  'Generic',
  'Iterator',
  'JsonValue',
  'KeyError',
  'List',
  'Literal',
  'Optional',
  'PageCall',
  'PaginationSpec',
  'RetryConfig',
  'Runtime',
  'RuntimeError',
  'SecuritySpec',
  'Servers',
  'SettledCall',
  'T',
  'TData',
  'Thread',
  'Tuple',
  'TypeError',
  'TypeVar',
  'Union',
  'ValueError',
  'Void',
];

/** Follow a `ref` chain through the model's named schemas; undefined on a miss or cycle. */
export function deref(schema: SchemaModel, model: ApiModel): SchemaModel | undefined {
  const seen = new Set<string>();
  let current = schema;
  while (current.kind === 'ref') {
    const { name } = current;
    if (seen.has(name)) return undefined;
    seen.add(name);
    const named = model.schemas.find((s) => s.name === name);
    if (named === undefined) return undefined;
    current = named.schema;
  }
  return current;
}

/**
 * The flattened view of an object or `allOf` composition — what every language
 * without intersection types renders. Later members win on property-name
 * conflicts (allOf refinement); returns undefined when a member is not an
 * object (nothing coherent to flatten).
 */
export function flattenAllOf(
  schema: SchemaModel,
  model: ApiModel
): { properties: PropertyModel[]; description?: string } | undefined {
  const resolved = deref(schema, model);
  if (resolved === undefined) return undefined;
  if (resolved.kind === 'object') {
    return { properties: resolved.properties, description: resolved.description };
  }
  if (resolved.kind !== 'intersection') return undefined;
  const merged = new Map<string, PropertyModel>();
  for (const member of resolved.members) {
    const flat = flattenAllOf(member, model);
    if (flat === undefined) return undefined;
    for (const property of flat.properties) merged.set(property.name, property);
  }
  return { properties: [...merged.values()], description: resolved.description };
}

/** The neutral discriminator dispatch table; each language renders its own idiom from it. */
export function discriminatorCases(
  schema: SchemaModel,
  model: ApiModel
):
  | { property: string; cases: Array<{ value: string; schemaName: string; schema: SchemaModel }> }
  | undefined {
  const resolved = deref(schema, model);
  if (resolved?.kind !== 'union' || resolved.discriminator === undefined) return undefined;
  const cases = [];
  for (const { value, schemaName } of resolved.discriminator.mapping) {
    const target = deref({ kind: 'ref', name: schemaName }, model);
    if (target === undefined) return undefined;
    cases.push({ value, schemaName, schema: target });
  }
  return { property: resolved.discriminator.propertyName, cases };
}

export function isNullable(schema: SchemaModel): boolean {
  return schema.kind === 'union' && schema.members.some((member) => member.kind === 'null');
}

/** The schema without its `null` union members (a single survivor is unwrapped). */
export function unwrapNullable(schema: SchemaModel): SchemaModel {
  if (schema.kind !== 'union' || !isNullable(schema)) return schema;
  const rest = schema.members.filter((member) => member.kind !== 'null');
  return rest.length === 1 ? rest[0] : { ...schema, members: rest };
}

/** Enum values plus language-safe SCREAMING_SNAKE member-name suggestions. */
export function enumValues(
  schema: SchemaModel
): { values: Array<string | number | boolean>; scalar: string; memberNames: string[] } | undefined {
  if (schema.kind !== 'enum') return undefined;
  // `casing` owns the value-to-word rules (`-1` → `MINUS_1`), and `uniqueIdentifiers` owns
  // the rest of "language-safe": two values may fold to one name (`a-b` and `a b`), and an
  // empty string folds to nothing at all — both must still yield distinct usable members.
  const memberNames = uniqueIdentifiers(
    schema.values.map((value) =>
      typeof value === 'string'
        ? casing.screaming(value)
        : `VALUE_${casing.screaming(String(value))}`
    ),
    { style: 'screaming' }
  );
  return { values: schema.values, scalar: schema.scalar, memberNames };
}

/** Description text as trimmed lines ready for any comment syntax; blank edges dropped. */
export function docText(description?: string): string[] {
  if (!description) return [];
  const lines = description.split(/\r\n|\n|\r/).map((line) => line.trim());
  while (lines.length > 0 && lines[0] === '') lines.shift();
  while (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
  return lines;
}

/** One pointer step over a (dereferenced) schema; an intersection takes the LAST member that resolves, since later `allOf` members refine earlier ones. */
function stepIntoSchema(
  schema: SchemaModel,
  key: string,
  model: ApiModel
): SchemaModel | undefined {
  if (schema.kind === 'object') return schema.properties.find((p) => p.name === key)?.schema;
  if (schema.kind === 'record') return schema.value;
  if (schema.kind === 'array' && /^(0|[1-9]\d*)$/.test(key)) return schema.items;
  if (schema.kind === 'intersection') {
    let match: SchemaModel | undefined;
    for (const member of schema.members) {
      const target = deref(member, model);
      if (target === undefined) continue;
      match = stepIntoSchema(target, key, model) ?? match;
    }
    return match;
  }
  return undefined;
}

/**
 * Resolve an RFC 6901 JSON pointer (`~1` → `/`, `~0` → `~`) over a schema, walking the
 * VALUE shape it describes: object property steps by name, record values for any token,
 * array items for numeric tokens, with `ref` steps resolved through the model's named
 * schemas (cycle-guarded) and intersections (`allOf`) resolved across their members.
 * Unions bail (genuinely ambiguous). Returns `undefined` on any miss.
 */
export function schemaAtPointer(
  schema: SchemaModel,
  pointer: string,
  model: ApiModel
): SchemaModel | undefined {
  // An `omit` root (a response without its writeOnly keys) walks its base; the dropped
  // keys are never a page's items or cursor.
  const root: SchemaModel = schema.kind === 'omit' ? { kind: 'ref', name: schema.base } : schema;
  let current = deref(root, model);
  if (current === undefined || (pointer !== '' && !pointer.startsWith('/'))) return undefined;
  if (pointer === '') return current;
  for (const token of pointer.slice(1).split('/')) {
    const key = token.replaceAll('~1', '/').replaceAll('~0', '~');
    const next = stepIntoSchema(current, key, model);
    if (next === undefined) return undefined;
    current = deref(next, model);
    if (current === undefined) return undefined;
  }
  return current;
}

/**
 * The wire-coerce hint for a response HEADER schema: `'integer'` / `'number'` /
 * `'boolean'` for scalar-ish leaves, `'string'` for everything else (headers are
 * strings on the wire; complex schemas have no sensible coercion). Resolves `ref`s
 * through the model, peels nullable unions and constraint-only `allOf` members.
 */
export function headerCoerceType(
  schema: SchemaModel,
  model: { schemas: readonly NamedSchemaModel[] },
  seen: Set<string> = new Set()
): 'string' | 'number' | 'integer' | 'boolean' {
  if (schema.kind === 'ref') {
    if (seen.has(schema.name)) return 'string';
    seen.add(schema.name);
    const named = model.schemas.find((entry) => entry.name === schema.name);
    if (named === undefined) return 'string';
    return headerCoerceType(named.schema, model, seen);
  }
  if (schema.kind === 'intersection') {
    const members = schema.members.filter((member) => member.kind !== 'unknown');
    if (members.length === 1) return headerCoerceType(members[0], model, seen);
    const types = [
      ...new Set(members.map((member) => headerCoerceType(member, model, new Set(seen)))),
    ];
    if (types.length === 1) return types[0];
    // An integer member refined by a number bound (or vice versa) stays numeric.
    if (types.every((type) => type === 'integer' || type === 'number')) return 'number';
    return 'string';
  }
  if (schema.kind === 'union') {
    const members = schema.members.filter((member) => member.kind !== 'null');
    if (members.length === 1) return headerCoerceType(members[0], model, seen);
    return 'string';
  }
  if (schema.kind === 'scalar' || schema.kind === 'enum') {
    if (schema.scalar === 'integer') return 'integer';
    if (schema.scalar === 'number') return 'number';
    if (schema.scalar === 'boolean') return 'boolean';
  }
  if (schema.kind === 'literal') {
    if (typeof schema.value === 'number') {
      return Number.isInteger(schema.value) ? 'integer' : 'number';
    }
    if (typeof schema.value === 'boolean') return 'boolean';
  }
  return 'string';
}

/**
 * Hoists flattenable inline `intersection` schemas (`allOf` or OAS 3.1 `$ref`
 * with siblings) into top-level {@link NamedSchemaModel} entries so nominal
 * SDK generators (Python, Go, Java, PHP) emit typed models instead of falling
 * back to `Any`/`any`/`Object`/`mixed`. Returns `model` unchanged when nothing
 * is lifted, and never mutates the input.
 */
export function liftInlineAllOf(
  model: ApiModel,
  options?: {
    readonly reserve?: Iterable<string>;
    readonly aliases?: (name: string) => Iterable<string>;
  },
): ApiModel {
  const usedNames = new Set<string>();
  const usedPascal = new Set<string>();
  const usedLower = new Set<string>();
  const keysFor = (name: string): string[] => {
    const keys = [name];
    const pascal = casing.pascal(name);
    if (pascal) keys.push(pascal);
    if (options?.aliases) {
      for (const alias of options.aliases(name)) {
        if (alias) keys.push(alias);
      }
    }
    return keys;
  };
  const reserveName = (name: string) => {
    for (const key of keysFor(name)) {
      usedNames.add(key);
      usedLower.add(key.toLowerCase());
      const pascal = casing.pascal(key);
      if (pascal) {
        usedPascal.add(pascal);
        usedLower.add(pascal.toLowerCase());
      }
    }
  };
  for (const name of reservedModuleNames()) reserveName(name);
  for (const name of SDK_RUNTIME_TYPE_NAMES) reserveName(name);
  if (options?.reserve) {
    for (const name of options.reserve) reserveName(name);
  }
  const baseReservedLower = new Set(usedLower);
  for (const s of model.schemas) {
    const pascal = casing.pascal(s.name);
    reserveName(s.name);
    // Java's typeName() appends `Model` when a schema collides with a runtime/JDK type (e.g. `Config` -> `ConfigModel`).
    if (pascal && baseReservedLower.has(pascal.toLowerCase())) {
      reserveName(`${pascal}Model`);
    }
  }

  const added: NamedSchemaModel[] = [];

  const allocateName = (baseName: string): string => {
    const base = casing.pascal(baseName) || 'InlineModel';
    const isFree = (candidate: string) =>
      keysFor(candidate).every((key) => {
        const pascal = casing.pascal(key);
        return (
          !usedNames.has(key) &&
          !usedLower.has(key.toLowerCase()) &&
          (!pascal || (!usedPascal.has(pascal) && !usedLower.has(pascal.toLowerCase())))
        );
      });
    if (isFree(base)) {
      reserveName(base);
      return base;
    }
    let suffix = 2;
    while (!isFree(`${base}${suffix}`)) {
      suffix++;
    }
    const chosen = `${base}${suffix}`;
    reserveName(chosen);
    return chosen;
  };

  const currentModel = (): ApiModel =>
    added.length === 0 ? model : { ...model, schemas: [...model.schemas, ...added] };

  const walkObjectProperties = (
    properties: readonly PropertyModel[],
    parentName: string,
  ): PropertyModel[] | undefined => {
    let changed = false;
    const next = properties.map((prop) => {
      const propSuffix = casing.pascal(prop.name) || 'Field';
      const walked = walkSchema(prop.schema, `${parentName}${propSuffix}`, true);
      if (walked === prop.schema) return prop;
      changed = true;
      return { ...prop, schema: walked };
    });
    return changed ? next : undefined;
  };

  const walkSchema = (
    schema: SchemaModel,
    candidateName: string,
    liftCurrentIntersection: boolean,
  ): SchemaModel => {
    switch (schema.kind) {
      case 'array': {
        const items = walkSchema(schema.items, `${candidateName}Item`, true);
        return items === schema.items ? schema : { ...schema, items };
      }
      case 'record': {
        const value = walkSchema(schema.value, `${candidateName}Value`, true);
        return value === schema.value ? schema : { ...schema, value };
      }
      case 'object': {
        const nextProps = walkObjectProperties(schema.properties, candidateName);
        return nextProps ? { ...schema, properties: nextProps } : schema;
      }
      case 'union': {
        const nonNull = schema.members.filter((m) => m.kind !== 'null');
        const singleNullable = nonNull.length === 1 && schema.members.length > 1;
        let changed = false;
        const nextMembers = schema.members.map((member) => {
          if (member.kind === 'null') return member;
          const next = singleNullable
            ? walkSchema(member, candidateName, true)
            : walkSchema(member, `${candidateName}Option`, true);
          if (next !== member) changed = true;
          return next;
        });
        return changed ? { ...schema, members: nextMembers } : schema;
      }
      case 'intersection': {
        if (liftCurrentIntersection && flattenAllOf(schema, currentModel()) !== undefined) {
          const name = allocateName(candidateName);
          let changed = false;
          const nextMembers = schema.members.map((member) => {
            // Preserve direct nested intersections inline; flattenAllOf merges them into this model.
            const next = walkSchema(member, name, false);
            if (next !== member) changed = true;
            return next;
          });
          const liftedSchema = changed ? { ...schema, members: nextMembers } : schema;
          added.push({ name, schema: liftedSchema });
          return {
            kind: 'ref',
            name,
            ...(schema.metadata ? { metadata: schema.metadata } : {}),
          };
        }
        let changed = false;
        const nextMembers = schema.members.map((member) => {
          const next = walkSchema(member, candidateName, false);
          if (next !== member) changed = true;
          return next;
        });
        return changed ? { ...schema, members: nextMembers } : schema;
      }
      default:
        return schema;
    }
  };

  let schemasChanged = false;
  const nextSchemas: NamedSchemaModel[] = [];
  for (const named of model.schemas) {
    const start = added.length;
    const walked = walkSchema(named.schema, named.name, false);
    if (walked === named.schema) {
      nextSchemas.push(named);
    } else {
      schemasChanged = true;
      // Emit models lifted from `named` before `named` itself so declaration-order
      // targets (e.g. Python/Pydantic) never hit forward-reference errors.
      nextSchemas.push(...added.slice(start), { ...named, schema: walked });
    }
  }
  const serviceAddedStart = added.length;

  const walkParams = <T extends { readonly name: string; readonly schema: SchemaModel }>(
    params: readonly T[],
    opBase: string,
  ): T[] | undefined => {
    let changed = false;
    const next = params.map((param) => {
      const suffix = casing.pascal(param.name) || 'Param';
      const walked = walkSchema(param.schema, `${opBase}${suffix}`, true);
      if (walked === param.schema) return param;
      changed = true;
      return { ...param, schema: walked };
    });
    return changed ? next : undefined;
  };

  let servicesChanged = false;
  const nextServices = model.services.map((service) => {
    let opsChanged = false;
    const nextOperations = service.operations.map((op) => {
      const opBase = casing.pascal(op.name) || 'Operation';
      const nextPathParams = walkParams(op.pathParams, opBase);
      const nextQueryParams = walkParams(op.queryParams, opBase);
      const nextHeaderParams = walkParams(op.headerParams, opBase);
      const nextCookieParams = walkParams(op.cookieParams, opBase);

      let nextRequestBody = op.requestBody;
      if (op.requestBody) {
        const walkedBody = walkSchema(op.requestBody.schema, `${opBase}Request`, true);
        if (walkedBody !== op.requestBody.schema) {
          nextRequestBody = { ...op.requestBody, schema: walkedBody };
        }
      }

      let responsesChanged = false;
      const nextSuccessResponses = op.successResponses.map((resp) => {
        const ct = resp.contentType.toLowerCase();
        if (ct === 'text/event-stream' || !ct.includes('json')) return resp;
        const walkedResp = walkSchema(resp.schema, `${opBase}Response`, true);
        if (walkedResp === resp.schema) return resp;
        responsesChanged = true;
        return { ...resp, schema: walkedResp };
      });

      const changed =
        nextPathParams !== undefined ||
        nextQueryParams !== undefined ||
        nextHeaderParams !== undefined ||
        nextCookieParams !== undefined ||
        nextRequestBody !== op.requestBody ||
        responsesChanged;

      if (!changed) return op;
      opsChanged = true;
      return {
        ...op,
        ...(nextPathParams ? { pathParams: nextPathParams } : {}),
        ...(nextQueryParams ? { queryParams: nextQueryParams } : {}),
        ...(nextHeaderParams ? { headerParams: nextHeaderParams } : {}),
        ...(nextCookieParams ? { cookieParams: nextCookieParams } : {}),
        ...(nextRequestBody !== op.requestBody ? { requestBody: nextRequestBody } : {}),
        ...(responsesChanged ? { successResponses: nextSuccessResponses } : {}),
      };
    });
    if (!opsChanged) return service;
    servicesChanged = true;
    return { ...service, operations: nextOperations };
  });

  if (added.length === 0 && !schemasChanged && !servicesChanged) {
    return model;
  }

  return {
    ...model,
    schemas: [...nextSchemas, ...added.slice(serviceAddedStart)],
    services: nextServices,
  };
}

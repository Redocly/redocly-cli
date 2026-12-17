// Emits Zod schemas from the IR. Each named schema becomes an
// `export const <Name>Schema = z.<…>;` — source-text templates mirroring the
// type renderer (`typescript/types.ts`) but targeting runtime validators instead of types.
// Operations with a JSON request or response body additionally land in the
// `operationSchemas` map, which powers the `zodValidation` client middleware.
//
// Only the `.min/.max/.int/.gt/.lt/.regex` refinements are emitted; format helpers
// (`.email/.uuid/.url`) are deferred. Refs become `z.lazy(() => …Schema)`,
// which sidesteps declaration ordering; some refs are emitted differently (see
// `planRefs`), because tsc cannot infer a const through `z.lazy` and expands the
// inferred type of every other ref in place.

import {
  allOperations,
  type ApiModel,
  type DiscriminatorModel,
  type PropertyModel,
  type ScalarKind,
  type SchemaMetadata,
  type SchemaModel,
  getOperationId,
} from '@redocly/client-generator';
import { codeLiteral, pascalCase, safeIdent } from '@redocly/client-generator/printers/typescript';

const INDENT = '    ';

/** `<Name>Schema` — the const identifier a named schema is bound to. */
function schemaConstName(name: string): string {
  return `${pascalCase(name)}Schema`;
}

type SchemaByName = ReadonlyMap<string, SchemaModel>;

const NO_SCHEMAS: SchemaByName = new Map();

/**
 * How one expression emits its refs: a ref to `self` as the bare const, read in a getter;
 * a ref to a schema in `typed` typed as `z.ZodType`; any other ref with its inferred type.
 */
type RefEmission = { typed: ReadonlySet<string>; self?: string };

const INFERRED_REFS: RefEmission = { typed: new Set() };

/** Map an IR schema to the Zod expression (source text) that validates it. */
export function schemaToZodExpression(
  schema: SchemaModel,
  byName: SchemaByName = NO_SCHEMAS,
  indent = '',
  refs: RefEmission = INFERRED_REFS
): string {
  return withRefinements(baseExpression(schema, byName, indent, refs), schema);
}

function baseExpression(
  schema: SchemaModel,
  byName: SchemaByName,
  indent: string,
  refs: RefEmission
): string {
  switch (schema.kind) {
    case 'scalar':
      return scalarExpression(schema.scalar, schema.metadata);
    case 'object':
      return objectExpression(schema.properties, byName, indent, refs);
    case 'array':
      return `z.array(${schemaToZodExpression(schema.items, byName, indent, refs)})`;
    case 'record':
      return `z.record(z.string(), ${schemaToZodExpression(schema.value, byName, indent, refs)})`;
    case 'ref':
      if (schema.name === refs.self) return schemaConstName(schema.name);
      return refs.typed.has(schema.name)
        ? `z.lazy((): z.ZodType => ${schemaConstName(schema.name)})`
        : `z.lazy(() => ${schemaConstName(schema.name)})`;
    case 'literal':
      return `z.literal(${codeLiteral(schema.value)})`;
    case 'enum':
      return enumExpression(schema.values);
    case 'union':
      return unionExpression(schema.members, schema.discriminator, byName, indent, refs);
    case 'intersection':
      return schema.members
        .map((member) => schemaToZodExpression(member, byName, indent, refs))
        .reduce((acc, next) => `${acc}.and(${next})`);
    case 'null':
      return 'z.null()';
    case 'unknown':
      return 'z.unknown()';
    case 'omit':
      return omitExpression(schema.base, schema.keys, byName, indent, refs);
  }
}

function scalarExpression(scalar: ScalarKind, metadata?: SchemaMetadata): string {
  switch (scalar) {
    case 'string':
      // `format: binary` is typed as `Blob` (see typescript/types.ts); validate it as one so the
      // zod schema agrees with the generated type instead of expecting a string.
      return metadata?.format === 'binary' ? 'z.instanceof(Blob)' : 'z.string()';
    case 'integer':
      return 'z.number().int()';
    case 'number':
      return 'z.number()';
    case 'boolean':
      return 'z.boolean()';
  }
}

/** A bare identifier key when valid, a quoted key otherwise. */
function propertyKeyText(name: string): string {
  return safeIdent(name) === name ? name : JSON.stringify(name);
}

/**
 * `z.object({ <key>: <expr>(.optional() when !required), … })` — multiline when non-empty.
 * A property with a ref to `refs.self` is a getter, so the ref is read after the declaration.
 */
function objectExpression(
  properties: PropertyModel[],
  byName: SchemaByName,
  indent: string,
  refs: RefEmission
): string {
  if (properties.length === 0) return 'z.object({})';
  const inner = indent + INDENT;
  const lines = properties.map((property, index) => {
    const getter = refs.self !== undefined && referencedNames(property.schema).includes(refs.self);
    const expr = schemaToZodExpression(
      property.schema,
      byName,
      getter ? inner + INDENT : inner,
      refs
    );
    const value = property.required ? expr : `${expr}.optional()`;
    const comma = index === properties.length - 1 ? '' : ',';
    const key = propertyKeyText(property.name);
    return getter
      ? `${inner}get ${key}() {\n${inner}${INDENT}return ${value};\n${inner}}${comma}`
      : `${inner}${key}: ${value}${comma}`;
  });
  return `z.object({\n${lines.join('\n')}\n${indent}})`;
}

/** All-string values → `z.enum([…])`; otherwise → a union of literals. */
function enumExpression(values: Array<string | number | boolean>): string {
  if (values.every((value) => typeof value === 'string')) {
    return `z.enum([${values.map((value) => JSON.stringify(value)).join(', ')}])`;
  }
  return `z.union([${values.map((value) => `z.literal(${codeLiteral(value)})`).join(', ')}])`;
}

/** `z.discriminatedUnion(…)` or `z.union([…])`; a single member collapses to that member's expression. */
function unionExpression(
  members: SchemaModel[],
  discriminator: DiscriminatorModel | undefined,
  byName: SchemaByName,
  indent: string,
  refs: RefEmission
): string {
  const exprs = members.map((member) => schemaToZodExpression(member, byName, indent, refs));
  if (exprs.length === 1) return exprs[0];
  return (
    discriminatedUnionExpression(members, discriminator, byName, refs) ??
    `z.union([${exprs.join(', ')}])`
  );
}

/**
 * `z.discriminatedUnion(…)` when the discriminator mapping covers exactly the members and
 * every member pins the discriminator as a required literal or enum with exactly its
 * mapped values. Otherwise `undefined`, and the union stays `z.union`.
 * zod cannot read the discriminant through an `allOf` intersection, so each option pipes
 * a loose object with the literal values into the member schema. `.pipe()` compiles only
 * when the member accepts the same values, so a member whose ref closes a cycle or is in
 * `refs.typed` is typed with an `any` input.
 */
function discriminatedUnionExpression(
  members: SchemaModel[],
  discriminator: DiscriminatorModel | undefined,
  byName: SchemaByName,
  refs: RefEmission
): string | undefined {
  if (!discriminator?.mapping.length) return undefined;
  const valuesByMember = new Map<string, string[]>();
  for (const member of members) {
    if (member.kind !== 'ref' || valuesByMember.has(member.name)) return undefined;
    valuesByMember.set(member.name, []);
  }
  for (const entry of discriminator.mapping) {
    const values = valuesByMember.get(entry.schemaName);
    if (!values) return undefined;
    values.push(entry.value);
  }
  for (const [name, values] of valuesByMember) {
    if (!values.length) return undefined;
    const target = byName.get(name);
    const pinned = target && pinnedValues(target, discriminator.propertyName);
    if (
      !pinned ||
      pinned.length !== values.length ||
      !values.every((value) => pinned.includes(value))
    )
      return undefined;
  }

  const key = propertyKeyText(discriminator.propertyName);
  const options = [...valuesByMember].map(([name, values]) => {
    const literal =
      values.length === 1
        ? codeLiteral(values[0])
        : `[${values.map((value) => codeLiteral(value)).join(', ')}]`;
    const typed = refs.typed.has(name) || name === refs.self;
    const returnType = typed ? ': z.ZodType<unknown, any>' : '';
    return `z.looseObject({ ${key}: z.literal(${literal}) }).pipe(z.lazy(()${returnType} => ${schemaConstName(name)}))`;
  });
  return `z.discriminatedUnion(${codeLiteral(discriminator.propertyName)}, [${options.join(', ')}])`;
}

/**
 * The values a schema pins a required property to (a literal or an enum), looking at its
 * inline object and the inline objects of an `allOf` intersection. Refs are not followed.
 */
function pinnedValues(
  schema: SchemaModel,
  propertyName: string
): Array<string | number | boolean> | undefined {
  if (schema.kind === 'object') {
    const property = schema.properties.find((prop) => prop.name === propertyName);
    if (!property?.required) return undefined;
    if (property.schema.kind === 'literal') return [property.schema.value];
    if (property.schema.kind === 'enum') return property.schema.values;
    return undefined;
  }
  if (schema.kind === 'intersection') {
    for (const member of schema.members) {
      const values = pinnedValues(member, propertyName);
      if (values) return values;
    }
  }
  return undefined;
}

/**
 * `<Base>Schema.omit({ k1: true, … })` when the base is a plain object schema.
 * `.omit` exists only on `ZodObject` — for any other base (an `allOf` intersection,
 * a union, …) the omission is distributed into the base's object members instead.
 */
function omitExpression(
  base: string,
  keys: string[],
  byName: SchemaByName,
  indent: string,
  refs: RefEmission
): string {
  const target = byName.get(base);
  if (target && target.kind !== 'object') {
    return schemaToZodExpression(
      applyOmit(target, keys, byName, new Set([base])),
      byName,
      indent,
      refs
    );
  }
  const mask = keys.map((key) => `${propertyKeyText(key)}: true`).join(', ');
  return `${schemaConstName(base)}.omit({ ${mask} })`;
}

/**
 * Remove `keys` from a schema that is not a plain object: objects drop the properties,
 * union/intersection members recurse, and a ref to an object becomes `<Ref>Schema.omit`
 * with only the keys that exist on it (zod's mask rejects unknown keys at the type
 * level). Cycles and non-object leaves return unchanged — there is nothing to omit.
 */
function applyOmit(
  schema: SchemaModel,
  keys: string[],
  byName: SchemaByName,
  seen: Set<string>
): SchemaModel {
  switch (schema.kind) {
    case 'object':
      return { ...schema, properties: schema.properties.filter((p) => !keys.includes(p.name)) };
    case 'union':
    case 'intersection':
      return {
        ...schema,
        members: schema.members.map((member) => applyOmit(member, keys, byName, seen)),
      };
    case 'ref': {
      if (seen.has(schema.name)) return schema;
      const target = byName.get(schema.name);
      if (!target) return schema;
      if (target.kind === 'object') {
        const present = keys.filter((key) =>
          target.properties.some((property) => property.name === key)
        );
        return present.length > 0 ? { kind: 'omit', base: schema.name, keys: present } : schema;
      }
      return applyOmit(target, keys, byName, new Set([...seen, schema.name]));
    }
    default:
      return schema;
  }
}

/** The named schemas that `schema` refers to; with `outsideProperties`, not those in an object property. */
function referencedNames(schema: SchemaModel, outsideProperties = false): string[] {
  switch (schema.kind) {
    case 'ref':
      return [schema.name];
    case 'omit':
      return [schema.base];
    case 'array':
      return referencedNames(schema.items, outsideProperties);
    case 'record':
      return referencedNames(schema.value, outsideProperties);
    case 'object':
      return outsideProperties
        ? []
        : schema.properties.flatMap((property) => referencedNames(property.schema));
    case 'union':
    case 'intersection':
      return schema.members.flatMap((member) => referencedNames(member, outsideProperties));
    default:
      return [];
  }
}

type Edges = ReadonlyMap<string, string[]>;

/**
 * Depth-first walk over `edges` from each root, with its own stack. Calls `closing` for
 * an edge to a schema that is still open, and `done` when a schema and all it reaches
 * are finished.
 */
function walk(
  roots: Iterable<string>,
  edges: Edges,
  on: { closing?: (from: string, to: string) => void; done?: (name: string, root: string) => void }
): void {
  const open = new Set<string>();
  const done = new Set<string>();
  for (const root of roots) {
    if (done.has(root)) continue;
    const path = [{ name: root, next: 0 }];
    open.add(root);
    while (path.length > 0) {
      const frame = path[path.length - 1];
      const targets = edges.get(frame.name) ?? [];
      if (frame.next === targets.length) {
        open.delete(frame.name);
        done.add(frame.name);
        path.pop();
        on.done?.(frame.name, root);
        continue;
      }
      const target = targets[frame.next++];
      if (open.has(target)) {
        on.closing?.(frame.name, target);
      } else if (!done.has(target) && edges.has(target)) {
        open.add(target);
        path.push({ name: target, next: 0 });
      }
    }
  }
}

/** The groups of schemas that all reach each other (Kosaraju's algorithm). */
function stronglyConnected(names: string[], edges: Edges): string[][] {
  const finished: string[] = [];
  walk(names, edges, { done: (name) => finished.push(name) });
  const reversed = new Map<string, string[]>(names.map((name) => [name, []]));
  for (const [from, targets] of edges) {
    for (const target of targets) reversed.get(target)?.push(from);
  }
  const groups = new Map<string, string[]>();
  walk(finished.reverse(), reversed, {
    done: (name, root) => {
      const group = groups.get(root) ?? [];
      group.push(name);
      groups.set(root, group);
    },
  });
  return [...groups.values()];
}

// tsc expands some steps of an inferred type in one go: a ref read through an object
// property, an optional property, the objects and containers inside an optional one, and
// the objects in a container at the top of a schema.
// A required object, a required container and a container that holds a ref directly end
// such a run. tsc fails (TS2589, and TS7056 under `declaration`) once a run is too deep or
// a type expands too many schema nodes. These limits keep every inferred type well below that.
const STEP_DEPTH = {
  ref: 6,
  optional: 3,
  object: 5,
  array: 4,
  record: 5,
  union: 2,
  intersection: 2,
} as const;
const MAX_DEPTH = 64;
const MAX_EXPANDED_NODES = 8000;

/**
 * The size of an inferred type: the depth, in `STEP_DEPTH` units, of the run that tsc
 * expands in one go from its top, and its nodes.
 */
type Expansion = { depth: number; nodes: number };

type RefPlanner = {
  /** How the declaration of the named schema emits its refs. */
  declaration(name: string): RefEmission;
  /** How an inline schema, such as an operation body, emits its refs. */
  inline(schema: SchemaModel): RefEmission;
};

/**
 * Plans how every expression emits its refs, so that the module passes strict tsc.
 *
 * A schema whose only cycle is a ref to itself in an object property reads that ref as
 * the bare const in a getter, and tsc infers its full type. Every other ref that closes a
 * cycle is typed as `z.ZodType`, and so is each ref that would take a run past `MAX_DEPTH`
 * or an inferred type past `MAX_EXPANDED_NODES`.
 */
function planRefs(schemas: ApiModel['schemas']): RefPlanner {
  const byName = new Map(schemas.map((named) => [named.name, named.schema]));
  const names = [...byName.keys()];
  const references: Edges = new Map(
    schemas.map((named) => [named.name, referencedNames(named.schema)])
  );
  const selfOnly = new Set(
    stronglyConnected(names, references)
      .filter(([name, ...others]) => others.length === 0 && references.get(name)?.includes(name))
      .map(([name]) => name)
      .filter((name) => !referencedNames(byName.get(name)!, true).includes(name))
  );
  const declarations = new Map<string, { typed: Set<string>; self?: string }>(
    names.map((name) => [name, { typed: new Set(), self: selfOnly.has(name) ? name : undefined }])
  );
  const expansions = new Map<string, Expansion>();
  walk(names, references, {
    closing: (from, to) => {
      const refs = declarations.get(from)!;
      if (to !== refs.self) refs.typed.add(to);
    },
    done: (name) => {
      expansions.set(name, expansion(byName.get(name)!, declarations.get(name)!, expansions));
    },
  });
  return {
    declaration: (name) => declarations.get(name) ?? INFERRED_REFS,
    inline: (schema) => {
      const refs = { typed: new Set<string>() };
      expansion(schema, refs, expansions);
      return refs;
    },
  };
}

/**
 * The expansion of the inferred type of `schema`. Adds to `refs.typed` each ref that would
 * push it past the limits. tsc expands a getter again at every level, so the depth at which
 * the run reaches `refs.self` adds to the depth of the schema.
 */
function expansion(
  schema: SchemaModel,
  refs: { typed: Set<string>; self?: string },
  expansions: ReadonlyMap<string, Expansion>
): Expansion {
  let selfDepth = 0;
  if (refs.self) {
    walkRuns(schema, refs.self, (name, depth, ownRun) => {
      if (name === refs.self && !ownRun) selfDepth = Math.max(selfDepth, depth);
      return depth;
    });
  }
  const maxDepth = MAX_DEPTH - selfDepth;
  let nodes = 0;
  const depth = walkRuns(
    schema,
    refs.self,
    (name, depth, _ownRun, typable) => {
      if (name === refs.self) return 0;
      const target = expansions.get(name);
      if (!target || refs.typed.has(name)) return depth;
      const tooLarge = depth + target.depth > maxDepth || nodes + target.nodes > MAX_EXPANDED_NODES;
      if (typable && tooLarge) {
        refs.typed.add(name);
        return depth;
      }
      nodes += target.nodes;
      return depth + target.depth;
    },
    () => (nodes += 1)
  );
  return { depth: depth + selfDepth, nodes };
}

/** Where a node sits, which decides whether and how deep tsc expands it in a run. */
type Place = 'top' | 'required' | 'optional' | 'element' | 'optionalElement' | 'member';

/**
 * Walks the runs that tsc expands in one go in the inferred type of `schema`, calling
 * `visit` once per node. `reach` gets each ref with the depth its run reaches it at, and
 * `ownRun` set when the run does not start at the top of `schema`; it returns the depth
 * after the ref. Returns the depth of the deepest point of the run from the top.
 */
function walkRuns(
  schema: SchemaModel,
  self: string | undefined,
  reach: (name: string, depth: number, ownRun: boolean, typable: boolean) => number,
  visit: () => void = () => {}
): number {
  const step = (node: SchemaModel, depth: number, place: Place, ownRun: boolean): number => {
    visit();
    if (place === 'required' && node.kind !== 'ref' && node.kind !== 'omit') {
      expand(node, 0, 'top', true);
      return depth;
    }
    return expand(node, depth, place, ownRun);
  };
  const expand = (node: SchemaModel, depth: number, place: Place, ownRun: boolean): number => {
    switch (node.kind) {
      case 'ref':
      case 'omit': {
        const name = node.kind === 'ref' ? node.name : node.base;
        const typable = node.kind === 'ref';
        if ((place === 'element' || place === 'optionalElement') && name !== self) {
          reach(name, STEP_DEPTH.ref, true, typable);
          return depth;
        }
        const read = place === 'top' || place === 'member' ? 0 : STEP_DEPTH.ref;
        return reach(name, depth + read, ownRun, typable);
      }
      case 'object': {
        const optional = place === 'optional' || place === 'optionalElement';
        const start = optional ? depth + STEP_DEPTH.object : depth;
        let deepest = start;
        for (const property of node.properties) {
          deepest = Math.max(
            deepest,
            property.required
              ? step(property.schema, start, 'required', ownRun)
              : step(property.schema, start + STEP_DEPTH.optional, 'optional', ownRun)
          );
        }
        return deepest;
      }
      case 'array':
        return step(node.items, depth + STEP_DEPTH.array, elementPlace(place), ownRun);
      case 'record':
        return step(node.value, depth + STEP_DEPTH.record, elementPlace(place), ownRun);
      case 'union':
        return Math.max(
          depth,
          ...node.members.map((member) =>
            step(member, depth + STEP_DEPTH.union, elementPlace(place), ownRun)
          )
        );
      case 'intersection':
        return Math.max(
          depth,
          ...node.members.map((member) =>
            step(member, depth + STEP_DEPTH.intersection, 'member', ownRun)
          )
        );
      default:
        return depth;
    }
  };
  return step(schema, 0, 'top', false);
}

function elementPlace(container: Place): Place {
  return container === 'optional' || container === 'optionalElement'
    ? 'optionalElement'
    : 'element';
}

/**
 * Chain the metadata refinements onto `expr`. Order: numeric/length
 * bounds, then `.regex` (the `.int()` for integers is already on the base).
 * `.optional()` is NOT applied here — optionality is a property-level concern
 * handled in `objectExpression`, so a top-level schema is never spuriously optional.
 */
function withRefinements(expr: string, schema: SchemaModel): string {
  const m = schema.metadata;
  if (!m) return expr;
  let out = expr;
  if (schema.kind === 'scalar' && schema.scalar === 'string') {
    if (m.minLength !== undefined) out = `${out}.min(${m.minLength})`;
    if (m.maxLength !== undefined) out = `${out}.max(${m.maxLength})`;
    if (m.pattern !== undefined) out = `${out}.regex(new RegExp(${JSON.stringify(m.pattern)}))`;
  }
  if (schema.kind === 'scalar' && (schema.scalar === 'number' || schema.scalar === 'integer')) {
    if (m.minimum !== undefined) out = `${out}.min(${m.minimum})`;
    if (m.maximum !== undefined) out = `${out}.max(${m.maximum})`;
    if (m.exclusiveMinimum !== undefined) out = `${out}.gt(${m.exclusiveMinimum})`;
    if (m.exclusiveMaximum !== undefined) out = `${out}.lt(${m.exclusiveMaximum})`;
  }
  if (schema.kind === 'array') {
    if (m.minItems !== undefined) out = `${out}.min(${m.minItems})`;
    if (m.maxItems !== undefined) out = `${out}.max(${m.maxItems})`;
  }
  return out;
}

/**
 * `<opName>: { request?: <expr>, response?: <expr> }` for every non-SSE operation with a
 * JSON request or response body — the operation's validators, keyed by the same id the
 * middleware sees at runtime (`ctx.operation.id`). SSE, binary, text, and void bodies
 * have no JSON payload to validate and are skipped.
 */
type OperationSchemaEntry = { name: string; request?: string; response?: string };

function operationSchemaEntries(
  model: ApiModel,
  byName: SchemaByName,
  refs: RefPlanner
): OperationSchemaEntry[] {
  const entries: OperationSchemaEntry[] = [];
  for (const op of allOperations(model.services)) {
    if (op.sse !== undefined) continue;
    const requestBody = op.requestBody;
    const request =
      requestBody && requestBody.contentType.toLowerCase().includes('json')
        ? schemaToZodExpression(requestBody.schema, byName, INDENT, refs.inline(requestBody.schema))
        : undefined;
    const jsonResponse = op.successResponses.find((response) =>
      response.contentType.toLowerCase().includes('json')
    );
    const response = jsonResponse
      ? schemaToZodExpression(jsonResponse.schema, byName, INDENT, refs.inline(jsonResponse.schema))
      : undefined;
    if (!request && !response) continue;
    // The SPEC operationId — the middleware looks entries up by `ctx.operation.id`,
    // which stays the spec id even when the emitted function name was renamed.
    entries.push({ name: getOperationId(op), request, response });
  }
  return entries;
}

function operationSchemasBlock(entries: OperationSchemaEntry[]): string {
  // The explicit `z.ZodType` annotation keeps the declaration-emit size proportional to
  // the operation count: the inferred type would serialize every schema's zod generics
  // and overflow tsc's limit (TS7056) on large APIs under `declaration: true`.
  const typeLines = entries.flatMap((entry) => [
    `${INDENT}${propertyKeyText(entry.name)}: {`,
    ...(entry.request ? [`${INDENT}${INDENT}request: z.ZodType;`] : []),
    ...(entry.response ? [`${INDENT}${INDENT}response: z.ZodType;`] : []),
    `${INDENT}};`,
  ]);
  const valueLines = entries.map((entry, index) => {
    const fields = [
      ...(entry.request ? [`request: ${entry.request}`] : []),
      ...(entry.response ? [`response: ${entry.response}`] : []),
    ].join(', ');
    const comma = index === entries.length - 1 ? '' : ',';
    return `${INDENT}${propertyKeyText(entry.name)}: { ${fields} }${comma}`;
  });
  return [
    '/**',
    ' * Request/response validators by operationId — powers `zodValidation`, or import one directly.',
    ' */',
    'export const operationSchemas: {',
    ...typeLines,
    '} = {',
    ...valueLines,
    '};',
  ].join('\n');
}

// The validation middleware, spliced verbatim after the schemas (matches the printer's
// double-quote/4-space style). Structurally compatible with the client's `Middleware`
// without importing it, so the zod module keeps its single `zod` dependency.
const VALIDATION_SUPPORT = `/** \`request\`/\`response\` validators for one operation (an absent side is not validated). */
export type OperationSchemaSet = { request?: z.ZodType; response?: z.ZodType };

const schemaIndex: Partial<Record<string, OperationSchemaSet>> = operationSchemas;

/** One flattened validation problem: the full nested path and a short preview of the value. */
export type ZodViolation = { path: string; message: string; received: string };

/** A request or response payload failed validation. Requests throw it; response handling is configurable. */
export class ZodValidationError extends Error {
    // Declared and assigned in the body, NOT as constructor parameter properties: those
    // need a transform, so they break \`node --experimental-strip-types\` for anything
    // importing this module (the generated CLI runs that way).
    readonly operationId: string;
    readonly direction: "request" | "response";
    readonly issues: z.ZodError["issues"];
    readonly violations: ZodViolation[];

    constructor(
        operationId: string,
        direction: "request" | "response",
        issues: z.ZodError["issues"],
        violations: ZodViolation[]
    ) {
        const detail = violations
            .slice(0, 5)
            .map((violation) => \`\${violation.path || "(root)"}: \${violation.message} (received \${violation.received})\`)
            .join("; ");
        const more = violations.length > 5 ? \`; …and \${violations.length - 5} more\` : "";
        super(\`\${direction === "request" ? "Request" : "Response"} validation failed for operation "\${operationId}": \${detail}\${more}\`);
        this.operationId = operationId;
        this.direction = direction;
        this.issues = issues;
        this.violations = violations;
        this.name = "ZodValidationError";
    }
}

// Flatten zod issues into leaf violations. Union branches (the nested \`errors\` of an
// \`invalid_union\` issue) are recursed into, so the message names the actual failing
// fields instead of just the union root ("Invalid input").
function flattenIssues(
    issues: z.ZodError["issues"],
    value: unknown,
    base: PropertyKey[] = []
): ZodViolation[] {
    const violations: ZodViolation[] = [];
    for (const issue of issues) {
        const path = [...base, ...issue.path];
        const nested = issue.code === "invalid_union" ? issue.errors : [];
        if (nested.length > 0) {
            for (const sub of nested) violations.push(...flattenIssues(sub, value, path));
        } else {
            violations.push({
                path: path.map(String).join("."),
                message: issue.message,
                received: preview(valueAt(value, path)),
            });
        }
    }
    return violations;
}

function valueAt(value: unknown, path: PropertyKey[]): unknown {
    let current = value;
    for (const key of path) {
        if (current === null || typeof current !== "object") return undefined;
        current = (current as Record<PropertyKey, unknown>)[key];
    }
    return current;
}

/** A short single-line preview of the offending value. NOTE: validation output can surface
 *  payload data — route \`onViolation\` to a scrubbed logger when responses may carry secrets. */
function preview(value: unknown): string {
    let text: string;
    try {
        text = JSON.stringify(value) ?? String(value);
    } catch {
        text = String(value);
    }
    return text.length > 80 ? \`\${text.slice(0, 77)}…\` : text;
}

export type ZodValidationOptions = {
    /** Validate request bodies before any network call; a failure THROWS (it is the caller's own bug). Default: true. */
    request?: boolean;
    /** Replace the outgoing body with the parsed result, dropping keys the schema does not declare
     *  (for strict-DTO servers that 400 on excess properties). Runs request validation. Default: false. */
    stripRequestBodies?: boolean;
    /** Response drift handling: \`"warn"\` (default) reports via \`onViolation\` and lets the call
     *  succeed — a server drifting from its description should not crash the consumer;
     *  \`"throw"\` fails the call (even on result-mode clients); \`false\` skips response validation. */
    response?: "warn" | "throw" | false;
    /** Sink for \`"warn"\` mode. Default: \`console.warn\` with the error message. */
    onViolation?: (error: ZodValidationError) => void;
};

/**
 * Schema-validation middleware for the generated client: \`use(zodValidation())\`.
 * Request bodies are validated before any network call and throw on failure; successful
 * JSON responses are validated against the operation's response schema and WARN by
 * default (see \`ZodValidationOptions.response\`). Operations without a schema pass
 * through untouched. Payloads are never mutated unless \`stripRequestBodies\` is set.
 */
export function zodValidation(options: ZodValidationOptions = {}) {
    const { request = true, stripRequestBodies = false, response = "warn", onViolation } = options;
    const report = onViolation ?? ((error: ZodValidationError) => console.warn(error.message));
    return {
        onRequest(context: { body?: unknown; operation: { id: string } }): void {
            if ((!request && !stripRequestBodies) || context.body === undefined) return;
            const schema = schemaIndex[context.operation.id]?.request;
            if (!schema) return;
            const result = schema.safeParse(context.body);
            if (!result.success) {
                throw new ZodValidationError(
                    context.operation.id,
                    "request",
                    result.error.issues,
                    flattenIssues(result.error.issues, context.body)
                );
            }
            // zod object schemas drop undeclared keys during parsing, so the parsed value
            // IS the declared shape (intersections keep their own zod semantics).
            if (stripRequestBodies) context.body = result.data;
        },
        async onResponse(incoming: Response, context: { operation: { id: string } }): Promise<void> {
            if (response === false || !incoming.ok) return;
            const schema = schemaIndex[context.operation.id]?.response;
            if (!schema) return;
            const contentType = (incoming.headers.get("content-type") ?? "").toLowerCase();
            if (!contentType.includes("json")) return;
            const payload: unknown = await incoming.clone().json();
            const result = schema.safeParse(payload);
            if (!result.success) {
                const error = new ZodValidationError(
                    context.operation.id,
                    "response",
                    result.error.issues,
                    flattenIssues(result.error.issues, payload)
                );
                if (response === "throw") throw error;
                report(error);
            }
        },
    };
}`;

/**
 * Render the full zod module source: the component schemas, then — when any operation
 * has a JSON body — the `operationSchemas` map and the `zodValidation` middleware.
 * `''` when there is nothing to emit.
 */
export function renderZodModule(model: ApiModel): string {
  const byName: SchemaByName = new Map(model.schemas.map((named) => [named.name, named.schema]));
  const refs = planRefs(model.schemas);
  const entries = operationSchemaEntries(model, byName, refs);
  if (model.schemas.length === 0 && entries.length === 0) return '';
  const blocks = [
    'import { z } from "zod/v4";',
    ...model.schemas.map(
      (named) =>
        `export const ${schemaConstName(named.name)} = ${schemaToZodExpression(named.schema, byName, '', refs.declaration(named.name))};`
    ),
  ];
  if (entries.length === 0) return blocks.join('\n\n');
  blocks.push(operationSchemasBlock(entries));
  return `${blocks.join('\n\n')}\n${VALIDATION_SUPPORT}\n`;
}

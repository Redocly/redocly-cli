import {
  dequal,
  HandledError,
  isPlainObject,
  isRef,
  logger,
  type Oas3Link,
  type Oas3MediaType,
  type Oas3Operation,
  type Oas3Parameter,
  type Oas3PathItem,
  type Oas3Paths,
  type Oas3Response,
  type Oas3Schema,
  type Oas3_1Schema,
  type OasRef,
  type Referenced,
} from '@redocly/openapi-core';
import { MIMEType } from 'node:util';

import type { AnyOas3Definition } from '../join/types.js';
import { OPENAPI3_METHOD_NAMES } from '../split/oas/constants.js';

type Schema = (Oas3Schema | Oas3_1Schema) & { examples?: unknown[] };
type Content = Record<string, Oas3MediaType>;
type ParameterMap = Map<string, Referenced<Oas3Parameter>>;
type PathParameters = { base: ParameterMap; supplement: ParameterMap };

function addExample(examples: NonNullable<Oas3MediaType['examples']>, key: string, value: unknown) {
  let name = key;
  for (let suffix = 2; Object.hasOwn(examples, name); suffix++) {
    if (dequal(examples[name], { value })) return;
    name = `${key}-${suffix}`;
  }
  examples[name] = { value };
}

function mediaKey(type: string) {
  if (!type.includes(';')) return type.trim().toLowerCase();
  try {
    const { essence, params } = new MIMEType(type);
    params.delete('charset');
    // MIMEType normalizes parameter names but preserves case-sensitive values.
    const entries = [...params].sort(([a], [b]) => a.localeCompare(b));
    return entries.length ? essence + ';' + JSON.stringify(entries) : essence;
  } catch {
    return type;
  }
}

export function mergeDescriptions(
  base: AnyOas3Definition,
  supplement: AnyOas3Definition,
  targets: WeakMap<OasRef, object>,
  links: Oas3Link[] = [],
  composedRefs = new WeakSet<OasRef>()
) {
  const renamedIds = new Map<string, string>();

  function resolve<T extends object>(value: Referenced<T>): T {
    if (!isRef(value)) return value;
    const target = targets.get(value);
    if (!target) throw new HandledError(`Cannot resolve ${value.$ref}.`);
    // The walker indexed each reference under the type of its target.
    return target as T;
  }

  const visited = new WeakMap<Schema, Set<Schema>>();
  const propertyNames = new WeakMap<object, string[]>();

  function namesOf(properties: object) {
    let names = propertyNames.get(properties);
    if (!names) {
      names = Object.keys(properties);
      propertyNames.set(properties, names);
    }
    return names;
  }

  function mergeSchemaDocs(primary: Referenced<Schema>, extra: Referenced<Schema>) {
    const schema = isRef(primary) ? targets.get(primary) : primary;
    const docs = isRef(extra) ? targets.get(extra) : extra;
    if (!isPlainObject<Schema>(schema) || !isPlainObject<Schema>(docs)) return;
    const seen = visited.get(schema) ?? new Set();
    if (seen.has(docs)) return;
    seen.add(docs);
    visited.set(schema, seen);

    // A composed target is a flattened copy. Write its missing annotations at the use site.
    const destination: Schema = isRef(primary) && composedRefs.has(primary) ? primary : schema;
    if (schema.description == null && docs.description)
      destination.description ??= docs.description;
    if (schema.example === undefined && docs.example !== undefined)
      destination.example = docs.example;
    if (!schema.examples && docs.examples) destination.examples ??= docs.examples;
    if (schema.properties && docs.properties) {
      // A shared model can appear opposite many small, operation-specific schemas.
      const baseNames = namesOf(schema.properties);
      const docNames = namesOf(docs.properties);
      for (const name of baseNames.length < docNames.length ? baseNames : docNames) {
        if (Object.hasOwn(schema.properties, name) && Object.hasOwn(docs.properties, name)) {
          mergeSchemaDocs(schema.properties[name], docs.properties[name]);
        }
      }
    }
    if (schema.items && schema.items !== true && docs.items && docs.items !== true) {
      mergeSchemaDocs(schema.items, docs.items);
    }
  }

  function mergeSchemaAndExamples(primary: Oas3MediaType, extra: Oas3MediaType) {
    if (primary.schema !== undefined && extra.schema !== undefined) {
      mergeSchemaDocs(primary.schema, extra.schema);
    } else if (extra.schema !== undefined) {
      primary.schema = extra.schema;
    }
    if (extra.examples) {
      primary.examples = { ...primary.examples, ...extra.examples };
      if (primary.example !== undefined) addExample(primary.examples, 'base', primary.example);
      delete primary.example;
    } else if (extra.example !== undefined) {
      if (primary.examples) {
        primary.examples = { ...primary.examples };
        addExample(primary.examples, 'supplement', extra.example);
      } else {
        primary.example = extra.example;
      }
    }
  }

  function mergeContent(primary: Content = {}, extra: Content = {}) {
    const content = { ...primary };
    const byMime = new Map<string, string>();
    for (const type of Object.keys(primary)) {
      const mime = mediaKey(type);
      if (!byMime.has(mime)) byMime.set(mime, type);
    }
    for (const [mediaType, media] of Object.entries(extra)) {
      const mime = mediaKey(mediaType);
      const key = Object.hasOwn(primary, mediaType) ? mediaType : (byMime.get(mime) ?? mediaType);
      const original = content[key] ?? primary[`${mime.split('/')[0]}/*`] ?? primary['*/*'];
      if (original) {
        const merged = { ...resolve(original) };
        mergeSchemaAndExamples(merged, resolve(media));
        content[key] = merged;
      } else {
        content[key] = media;
      }
    }
    return content;
  }

  function indexParameters(parameters: Oas3PathItem['parameters']): ParameterMap {
    const indexed: ParameterMap = new Map();
    for (const parameter of parameters ?? []) {
      const { name, in: location } = resolve(parameter);
      indexed.set(`${location}:${location === 'header' ? name.toLowerCase() : name}`, parameter);
    }
    return indexed;
  }

  function mergeParameters(
    primary: Oas3PathItem | Oas3Operation,
    extra: ParameterMap,
    inherited?: ParameterMap
  ) {
    if (!extra.size) return;
    const parameters = indexParameters(primary.parameters);
    for (const [key, parameter] of extra) {
      const original = parameters.get(key) ?? inherited?.get(key);
      if (!original) {
        // A new path parameter from a partial description belongs only to its operations.
        if (inherited) parameters.set(key, parameter);
        continue;
      }
      const existing = resolve(original);
      const merged = { ...existing };
      const docs = resolve(parameter);
      if (docs.description) merged.description = docs.description;
      if (docs.content && merged.schema === undefined) {
        merged.content = mergeContent(merged.content, docs.content);
      } else if (!merged.content) {
        mergeSchemaAndExamples(merged, docs);
      }
      if (!dequal(existing, merged)) parameters.set(key, merged);
    }
    if (parameters.size) primary.parameters = [...parameters.values()];
  }

  function mergeResponse(primary: Oas3Response, extra: Oas3Response, status: string) {
    const existing = resolve(primary);
    const body = { ...existing };
    const docs = resolve(extra);
    if (docs.description && docs.description !== status) body.description = docs.description;
    if (docs.content) body.content = mergeContent(body.content, docs.content);
    if (docs.headers) body.headers = { ...docs.headers, ...body.headers };
    if (docs.links) body.links = { ...docs.links, ...body.links };
    return dequal(existing, body) ? primary : body;
  }

  const schemes = new Map(Object.entries(base.components?.securitySchemes ?? {}));

  function importOperation(operation: Oas3Operation) {
    const security = operation.security ?? supplement.security;
    if (!security) {
      // An omitted operation security field inherits the merged document's root requirements.
      return base.security?.length ? { ...operation, security: [] } : { ...operation };
    }
    for (const requirement of security) {
      for (const name of Object.keys(requirement)) {
        const scheme = supplement.components?.securitySchemes?.[name];
        if (!scheme) continue;
        const existing = schemes.get(name);
        if (existing && !dequal(resolve(existing), resolve(scheme))) {
          throw new HandledError(
            `The security scheme "${name}" has different definitions. Rename one before merging.`
          );
        }
        schemes.set(name, existing ?? scheme);
      }
    }
    return { ...operation, security };
  }

  function mergeOperation(
    primary: Oas3Operation | undefined,
    docs: Oas3Operation,
    path: PathParameters,
    location: string
  ) {
    const operation = primary ? { ...primary } : importOperation(docs);
    const parameters = new Map([...path.supplement, ...indexParameters(docs.parameters)]);
    mergeParameters(operation, parameters, path.base);
    if (!primary) return operation;
    if (operation.operationId && docs.operationId && operation.operationId !== docs.operationId) {
      renamedIds.set(docs.operationId, operation.operationId);
      logger.warn(
        `${location} has operation IDs "${operation.operationId}" and "${docs.operationId}". Keeping "${operation.operationId}".\n`
      );
    }
    if (docs.operationId) operation.operationId ??= docs.operationId;
    if (docs.summary) operation.summary = docs.summary;
    if (docs.description) operation.description = docs.description;
    if (docs.tags) operation.tags ??= docs.tags;
    if (docs.requestBody && primary.requestBody) {
      const request = resolve(primary.requestBody);
      const extra = resolve(docs.requestBody);
      const body = { ...request, content: mergeContent(request.content, extra.content) };
      if (extra.description) body.description = extra.description;
      if (!dequal(request, body)) operation.requestBody = body;
    } else if (docs.requestBody) {
      operation.requestBody = docs.requestBody;
    }
    if (!docs.responses) return operation;
    operation.responses = { ...primary.responses };
    for (const [status, response] of Object.entries(docs.responses)) {
      const original = primary.responses?.[status];
      if (status.startsWith('x-') && original) continue;
      operation.responses[status] = original ? mergeResponse(original, response, status) : response;
    }
    return operation;
  }

  function mergePath(
    path: string,
    original: Referenced<Oas3PathItem> | undefined,
    docs: Oas3PathItem
  ) {
    const existing = original && resolve(original);
    const primary = { ...(existing ?? docs) };
    if (docs.summary) primary.summary = docs.summary;
    if (docs.description) primary.description = docs.description;
    const supplement = indexParameters(docs.parameters);
    if (existing) mergeParameters(primary, supplement);
    const parameters = { base: indexParameters(primary.parameters), supplement };
    for (const method of OPENAPI3_METHOD_NAMES) {
      const operation = docs[method];
      if (!operation) continue;
      primary[method] = mergeOperation(
        existing?.[method],
        operation,
        parameters,
        `${method.toUpperCase()} ${path}`
      );
    }
    if (docs.additionalOperations) {
      const additional = { ...existing?.additionalOperations };
      for (const [method, operation] of Object.entries(docs.additionalOperations)) {
        const original = additional[method];
        additional[method] = mergeOperation(
          original && resolve(original),
          resolve(operation),
          parameters,
          `${method} ${path}`
        );
      }
      primary.additionalOperations = additional;
    }
    return original && dequal(existing, primary) ? original : primary;
  }

  const paths: Oas3Paths = { ...base.paths };
  for (const [path, item] of Object.entries(supplement.paths ?? {})) {
    if (path.startsWith('x-')) {
      paths[path] ??= item;
    } else {
      paths[path] = mergePath(path, paths[path], resolve(item));
    }
  }
  for (const link of links) {
    if (link.operationId) link.operationId = renamedIds.get(link.operationId) ?? link.operationId;
  }
  const merged = { ...base, paths };
  if (schemes.size) {
    merged.components = { ...base.components, securitySchemes: Object.fromEntries(schemes) };
  }
  if (supplement.tags?.length) {
    const tags = new Map(base.tags?.map((tag) => [tag.name, tag]));
    for (const tag of supplement.tags) {
      if (!tags.has(tag.name)) tags.set(tag.name, tag);
    }
    merged.tags = [...tags.values()];
  }
  return merged;
}

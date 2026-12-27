import {
  BaseResolver,
  detectSpec,
  getTypes,
  isPlainObject,
  normalizeTypes,
  normalizeVisitors,
  resolveDocument,
  walkDocument,
  type Document,
  type Oas3Header,
  type Oas3Info,
  type Oas3MediaType,
  type Oas3Operation,
  type Oas3Parameter,
  type Oas3RequestBody,
  type Oas3SecurityRequirement,
  type Oas3SecurityScheme,
  type Oas3Server,
  type Oas3Visitor,
  type Referenced,
  type UserContext,
} from '@redocly/openapi-core';

import { shapeReference, shapeSchema, type SchemaModels, type SchemaNode } from './schema.js';

export type CollectedResponse = {
  code: string;
  content: Record<string, Oas3MediaType>;
  /** The schema of a header is the target of its `$ref`. */
  headers: Record<string, Oas3Header>;
};

export type CollectedOperation = {
  path: string;
  method: string;
  operation: Oas3Operation;
  parameters: Oas3Parameter[];
  /** The parameters of the path item. */
  pathParameters: Oas3Parameter[];
  requestBody?: Oas3RequestBody;
  responses: CollectedResponse[];
};

/**
 * What the model is built from. A `$ref` to a parameter, a request body, a response, a header,
 * a media type, or a path item is replaced with its target.
 */
export type CollectedApi = {
  info?: Oas3Info;
  servers: Oas3Server[];
  security?: Oas3SecurityRequirement[];
  securitySchemes: Map<string, Oas3SecurityScheme>;
  namedSchemas: Record<string, Referenced<SchemaNode>>;
  schemaModels: SchemaModels;
  /** The operations of `paths`. A webhook or a callback is not an operation of the client. */
  operations: CollectedOperation[];
};

/** Walk the description once: collect the operations, and build the model of every schema. */
export async function collectApi(document: Document): Promise<CollectedApi> {
  const specVersion = detectSpec(document.parsed);
  const types = normalizeTypes(getTypes(specVersion));
  const resolvedRefMap = await resolveDocument({
    rootDocument: document,
    rootType: types.Root,
    externalRefResolver: new BaseResolver(),
  });

  const api: CollectedApi = {
    servers: [],
    securitySchemes: new Map(),
    namedSchemas: {},
    schemaModels: new Map(),
    operations: [],
  };
  // Keywords beside a `$ref` apply from 3.1 on.
  const refSiblingsApply = specVersion !== 'oas3_0';
  // The path item and the operation the walk is inside.
  let path: string;
  let pathParameters: Oas3Parameter[];
  let operation: CollectedOperation;

  const visitor: Oas3Visitor = {
    Root(root) {
      api.info = root.info;
      api.servers = root.servers ?? [];
      api.security = root.security;
    },
    Components(components) {
      api.namedSchemas = components.schemas ?? {};
    },
    NamedSecuritySchemes: {
      SecurityScheme(scheme, { key }) {
        api.securitySchemes.set(String(key), scheme);
      },
    },
    // The walker leaves a schema after the schemas inside it, and a `$ref` after its target,
    // so the models a schema is built from are ready when it is left.
    Schema: {
      leave(schema, { location }) {
        // The walker brings a boolean schema here too, such as a member of `allOf`.
        if (!isPlainObject(schema)) return;
        const model = shapeSchema(schema, api.schemaModels, location.pointer, refSiblingsApply);
        api.schemaModels.set(schema, model);
      },
    },
    ref: {
      leave(reference, { type }, target) {
        if (type.name !== 'Schema') return;
        const model = shapeReference(reference, target, api.schemaModels, refSiblingsApply);
        api.schemaModels.set(reference, model);
      },
    },
    // Under `Paths`, the walker enters only the path items of `paths` and their own operations:
    // the operations of a callback are not entered, and a webhook is outside `paths`.
    Paths: {
      PathItem: {
        enter(pathItem, { key, resolve }) {
          path = String(key);
          pathParameters = resolveParameters(pathItem.parameters, resolve);
        },
        Operation: {
          enter(node, { key, resolve }) {
            operation = {
              path,
              method: String(key),
              operation: node,
              parameters: resolveParameters(node.parameters, resolve),
              pathParameters,
              responses: [],
            };
            api.operations.push(operation);
          },
          RequestBody(requestBody, { resolve }) {
            const content = resolveValues(requestBody.content, resolve);
            operation.requestBody = { ...requestBody, content };
          },
          Response(response, { key, resolve }) {
            const headers = resolveValues(response.headers, resolve);
            for (const [name, header] of Object.entries(headers)) {
              headers[name] = { ...header, schema: header.schema && resolve(header.schema).node };
            }
            const content = resolveValues(response.content, resolve);
            operation.responses.push({ code: String(key), content, headers });
          },
        },
      },
    },
  };

  walkDocument({
    document,
    rootType: types.Root,
    normalizedVisitors: normalizeVisitors(
      [{ severity: 'warn', ruleId: 'client-generator', visitor }],
      types
    ),
    resolvedRefMap,
    ctx: { problems: [], specVersion, visitorsData: {} },
  });

  return api;
}

/** The parameters, where every `$ref` is replaced with its target. */
function resolveParameters(
  parameters: Array<Referenced<Oas3Parameter>> | undefined,
  resolve: UserContext['resolve']
): Oas3Parameter[] {
  // `generateClient` stops a description with a `$ref` that does not resolve.
  return (parameters ?? []).flatMap((parameter) => resolve(parameter).node ?? []);
}

/** A copy of the map, where every `$ref` is replaced with its target. */
function resolveValues<Node extends object>(
  map: Record<string, Referenced<Node>> | undefined,
  resolve: UserContext['resolve']
): Record<string, Node> {
  const resolved: Record<string, Node> = {};
  for (const [key, value] of Object.entries(map ?? {})) {
    const { node } = resolve(value);
    // `generateClient` stops a description with a `$ref` that does not resolve.
    if (node !== undefined) resolved[key] = node;
  }
  return resolved;
}

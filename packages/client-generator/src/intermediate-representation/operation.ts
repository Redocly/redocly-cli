import type { Oas3Operation, Oas3Parameter, Oas3RequestBody } from '@redocly/openapi-core';

import { NotSupportedError } from '../errors.js';
import { reportFinding } from '../findings.js';
import type { CollectedApi } from './collect.js';
import { createRequestBodyProjector } from './directional.js';
import type {
  NamedSchemaModel,
  OperationModel,
  ParamModel,
  RequestBodyModel,
  SchemaModel,
  SecuritySchemeModel,
} from './model.js';
import { shapeResponses } from './response.js';
import { mergeMetadata, modelOf, type SchemaModels } from './schema.js';
import { resolveOperationSecurity } from './security.js';

/** The methods a generated client can send. `fetch` forbids `TRACE`. */
const SENDABLE_METHODS: ReadonlyArray<OperationModel['method']> = [
  'get',
  'post',
  'put',
  'delete',
  'patch',
  'head',
  'options',
];

/** The operations the client can send, in the order of the paths. The others are reported. */
export function shapeOperations(
  collected: CollectedApi,
  namedSchemas: NamedSchemaModel[],
  securitySchemes: SecuritySchemeModel[]
): OperationModel[] {
  const { schemaModels } = collected;
  const schemasByName = new Map(namedSchemas.map(({ name, schema }) => [name, schema]));
  const projectRequestBody = createRequestBodyProjector(namedSchemas, schemasByName);
  const sendableSchemes = new Set(securitySchemes.map((scheme) => scheme.key));

  const routes = collected.operations.flatMap((route) => {
    const method = SENDABLE_METHODS.find((sendable) => sendable === route.method);
    if (method) return [{ ...route, method }];

    const methodName = route.method.toUpperCase();
    const { operationId } = route.operation;
    reportFinding({
      kind: 'operation-skipped',
      message: `skipped ${methodName} ${route.path} — the generated client cannot send ${methodName} requests.`,
      operations: operationId === undefined ? [] : [operationId],
    });
    return [];
  });
  // Every declared operationId is taken first, so a made-up name never collides with one.
  const usedNames = new Set<string>();
  for (const { operation } of routes) {
    if (operation.operationId) usedNames.add(operation.operationId);
  }

  return routes.map((route) => {
    const { method, path } = route;
    // The pagination extension is not a part of the OpenAPI types.
    const operation: Oas3Operation & { 'x-redoclyPagination'?: unknown } = route.operation;
    const parameters = shapeParameters(
      [...route.parameters, ...route.pathParameters],
      schemaModels,
      `${method.toUpperCase()} ${path}`
    );
    const parametersIn = (location: ParamModel['in']): ParamModel[] =>
      parameters.filter((parameter) => parameter.in === location);

    return {
      name: operation.operationId ?? takeUniqueName(fallbackOperationName(method, path), usedNames),
      method,
      path,
      summary: operation.summary,
      description: operation.description,
      pathParams: parametersIn('path'),
      queryParams: parametersIn('query'),
      headerParams: parametersIn('header'),
      cookieParams: parametersIn('cookie'),
      requestBody:
        route.requestBody && shapeRequestBody(route.requestBody, schemaModels, projectRequestBody),
      ...shapeResponses(route.responses, schemaModels, schemasByName),
      security: resolveOperationSecurity(operation.security ?? collected.security, sendableSchemes),
      tags: operation.tags ?? [],
      paginationExtension: operation['x-redoclyPagination'],
    };
  });
}

/** `get` and `/pets/{id}` give `getPetsId`. */
function fallbackOperationName(method: string, path: string): string {
  const words = path.split(/[^A-Za-z0-9]+/).filter(Boolean);
  return method + words.map((word) => word[0].toUpperCase() + word.slice(1)).join('');
}

/** `base`, or `base2`, `base3`, … when it is taken. The result is added to `used`. */
function takeUniqueName(base: string, used: Set<string>): string {
  let name = base;
  let suffix = 2;
  while (used.has(name)) name = `${base}${suffix++}`;
  used.add(name);
  return name;
}

/** The first parameter with a name and a location wins: the operation's own ones come first. */
function shapeParameters(
  parameters: Oas3Parameter[],
  schemaModels: SchemaModels,
  operation: string
): ParamModel[] {
  const byNameAndLocation = new Map<string, ParamModel>();
  for (const node of parameters) {
    const parameter = shapeParameter(node, schemaModels, operation);
    const id = `${parameter.in}:${parameter.name}`;
    if (!byNameAndLocation.has(id)) byNameAndLocation.set(id, parameter);
  }
  return [...byNameAndLocation.values()];
}

function shapeParameter(
  parameter: Oas3Parameter,
  schemaModels: SchemaModels,
  operation: string
): ParamModel {
  const { style } = parameter;
  // The model has a place for these locations only. The 3.2 `querystring` is not supported.
  // A Swagger 2 `body` or `formData` parameter has another location when the conversion did
  // not turn it into a request body: one of a path item, or one behind a `$ref`.
  const location = (['path', 'query', 'header', 'cookie'] as const).find(
    (sendable) => sendable === parameter.in
  );
  if (location === undefined) {
    throw new NotSupportedError(
      `Unsupported parameter location "${parameter.in}" for ${parameter.name} in ${operation}`
    );
  }

  const schema = modelOf(schemaModels, parameter.schema);
  const model: ParamModel = {
    name: parameter.name,
    in: location,
    // The emitter reads `deprecated` from the schema, and a parameter can declare it itself.
    schema: parameter.deprecated
      ? { ...schema, metadata: mergeMetadata(schema.metadata, { deprecated: true }) }
      : schema,
    required: Boolean(parameter.required),
    description: parameter.description,
  };
  if (location !== 'query') return model;

  const isQueryStyle =
    style === 'form' ||
    style === 'spaceDelimited' ||
    style === 'pipeDelimited' ||
    style === 'deepObject';
  return {
    ...model,
    style: isQueryStyle ? style : undefined,
    explode: parameter.explode,
    allowReserved: parameter.allowReserved,
  };
}

/** The body in the content type the client prefers, without the `readOnly` properties. */
function shapeRequestBody(
  requestBody: Oas3RequestBody,
  schemaModels: SchemaModels,
  project: (schema: SchemaModel) => SchemaModel
): RequestBodyModel | undefined {
  const { content } = requestBody;
  // JSON first, then the other types the client encodes, then the first one declared.
  const contentType = [
    'application/json',
    'application/merge-patch+json',
    'application/x-www-form-urlencoded',
    'multipart/form-data',
    ...Object.keys(content),
  ].find((candidate) => content[candidate]);
  if (contentType === undefined) return undefined;

  const schema = modelOf(schemaModels, content[contentType].schema);
  return {
    contentType,
    schema: project(schema),
    required: Boolean(requestBody.required),
    description: requestBody.description,
  };
}

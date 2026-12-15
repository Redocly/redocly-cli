import type { CollectedResponse } from './collect.js';
import { stripDirectional } from './directional.js';
import type { OperationModel, ResponseBodyModel, SchemaModel, SseModel } from './model.js';
import { modelOf, type SchemaModels } from './schema.js';

/**
 * The response fields of an operation. The client returns one response: an exact 2xx code
 * wins over `2XX`, and `default` is the success only when the operation declares neither.
 * It throws the 4xx and the 5xx ones, and a `default` that is not the success.
 */
export function shapeResponses(
  responses: CollectedResponse[],
  schemaModels: SchemaModels,
  schemasByName: Map<string, SchemaModel>
): Pick<OperationModel, 'successResponses' | 'successResponseHeaders' | 'errorResponses' | 'sse'> {
  const withCode = (wanted: string) => responses.find(({ code }) => code === wanted);
  const fallback = withCode('default');
  const success =
    responses.find(({ code }) => Number(code) >= 200 && Number(code) < 300) ??
    withCode('2XX') ??
    fallback;
  const errors = responses.filter(
    ({ code }) => code === '4XX' || code === '5XX' || (Number(code) >= 400 && Number(code) < 600)
  );
  if (fallback && fallback !== success) errors.push(fallback);

  const successResponses = success ? shapeBodies(success, schemaModels) : [];
  const headers = Object.entries(success?.headers ?? {}).map(([name, header]) => ({
    name: name.toLowerCase(),
    schema: modelOf(schemaModels, header.schema),
    ...(header.required === true ? { required: true } : {}),
  }));

  return {
    // A `writeOnly` property is never returned, so it leaves the success responses.
    successResponses: successResponses.map((response) => ({
      ...response,
      schema: stripDirectional(response.schema, 'writeOnly', schemasByName),
    })),
    successResponseHeaders: headers.length > 0 ? headers : undefined,
    errorResponses: errors.flatMap((error) =>
      shapeBodies(error, schemaModels).map(({ contentType, schema, status }) => ({
        contentType,
        schema,
        status,
      }))
    ),
    // The events keep the `writeOnly` properties: only the response body loses them.
    sse: sseFromResponses(successResponses),
  };
}

/** One body for each media type of the response. */
function shapeBodies(
  { code, content }: CollectedResponse,
  schemaModels: SchemaModels
): ResponseBodyModel[] {
  const isNamedStatus = code === 'default' || code === '2XX' || code === '4XX' || code === '5XX';
  return Object.entries(content).map(([contentType, media]) => {
    const body: ResponseBodyModel = {
      contentType,
      schema: modelOf(schemaModels, media.schema),
      status: isNamedStatus ? code : Number(code),
    };

    if ('itemSchema' in media) {
      body.itemSchema = modelOf(schemaModels, media.itemSchema);
    }

    return body;
  });
}

/**
 * The operation's SSE facts, from its `text/event-stream` success response (exact media
 * type, parameters and case ignored). The event schema prefers the 3.2 `itemSchema` over
 * the response `schema`, skipping typeless slots; structured kinds stream as JSON,
 * scalar-ish ones as raw text.
 */
export function sseFromResponses(successResponses: ResponseBodyModel[]): SseModel | undefined {
  const response = successResponses.find(
    (candidate) => candidate.contentType.split(';')[0].trim().toLowerCase() === 'text/event-stream'
  );
  if (response === undefined) return undefined;
  const declared =
    response.itemSchema && response.itemSchema.kind !== 'unknown'
      ? response.itemSchema
      : response.schema.kind !== 'unknown'
        ? response.schema
        : undefined;
  if (declared === undefined) return { dataKind: 'text' };
  const streamsJson =
    declared.kind === 'object' ||
    declared.kind === 'ref' ||
    declared.kind === 'array' ||
    declared.kind === 'record' ||
    declared.kind === 'union' ||
    declared.kind === 'intersection';
  return { eventSchema: declared, dataKind: streamsJson ? 'json' : 'text' };
}

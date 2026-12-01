import { isRef, type Oas3Responses } from '@redocly/openapi-core';

import { resolveContentByType } from './resolve-content-by-type.js';

// An explicit status code wins over its range, such as `2XX`, and the range wins over `default`.
export function getResponseKeyByStatusCode(
  descriptionResponses: Oas3Responses,
  statusCode: number
): string | undefined {
  return [String(statusCode), `${Math.floor(statusCode / 100)}XX`, 'default'].find(
    (responseKey) => responseKey in descriptionResponses
  );
}

export function getResponseSchema({
  statusCode,
  contentType,
  descriptionResponses,
}: {
  statusCode: number;
  contentType: string;
  descriptionResponses?: Record<string, any>;
}) {
  if (!descriptionResponses) return undefined;

  const responseKey = getResponseKeyByStatusCode(descriptionResponses, statusCode);
  const response = responseKey ? descriptionResponses[responseKey] : undefined;

  return resolveContentByType(response?.content, contentType)?.schema;
}

// Header names are case-insensitive, and fetch reports them in lowercase.
export function getResponseHeadersSchema({
  statusCode,
  descriptionResponses,
}: {
  statusCode: number;
  descriptionResponses?: Oas3Responses;
}) {
  if (!descriptionResponses) return undefined;

  const responseKey = getResponseKeyByStatusCode(descriptionResponses, statusCode);
  const headers = responseKey ? descriptionResponses[responseKey]?.headers : undefined;
  if (!headers) return undefined;

  return {
    type: 'object',
    properties: Object.fromEntries(
      Object.entries(headers).map(([name, header]) => [
        name.toLowerCase(),
        !header || isRef(header)
          ? undefined
          : (header.schema ?? Object.values(header.content ?? {})[0]?.schema),
      ])
    ),
  };
}

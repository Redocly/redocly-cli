import { isPlainObject } from '@redocly/openapi-core';

const DUMMY_HOST = 'drift.local';
const DUMMY_BASE_URL = `http://${DUMMY_HOST}`;

export function isSyntheticHost(host: string | undefined): boolean {
  return host === DUMMY_HOST;
}

const IGNORED_UNDOCUMENTED_HEADERS = new Set([
  'accept',
  'accept-charset',
  'accept-encoding',
  'accept-language',
  'authorization',
  'baggage',
  'cache-control',
  'cdn-loop',
  'cookie',
  'connection',
  'content-length',
  'content-type',
  'dpr',
  'dnt',
  'downlink',
  'ect',
  'forwarded',
  'host',
  'if-match',
  'if-modified-since',
  'if-none-match',
  'if-range',
  'if-unmodified-since',
  'origin',
  'pragma',
  'priority',
  'range',
  'referer',
  'sec-fetch-dest',
  'sec-fetch-mode',
  'sec-fetch-site',
  'sec-fetch-user',
  'sec-gpc',
  'sentry-trace',
  'te',
  'traceparent',
  'tracestate',
  'upgrade',
  'upgrade-insecure-requests',
  'user-agent',
  'via',
  'x-client-trace-id',
  'x-cloud-trace-context',
  'x-correlation-id',
  'x-http-method-override',
  'x-hub-signature',
  'x-hub-signature-256',
  'x-method-override',
  'x-real-ip',
  'x-request-id',
  'x-forwarded-for',
  'x-forwarded-host',
  'x-forwarded-port',
  'x-forwarded-proto',
]);

const IGNORED_UNDOCUMENTED_HEADER_PREFIXES = [
  'cf-',
  'sec-ch-',
  'sec-fetch-',
  'x-amz-',
  'x-amzn-',
  'x-b3-',
  'x-envoy-',
  'x-forwarded-',
  'x-github-',
];

const SET_COOKIE_SEPARATOR = '\n';

export function splitSetCookieHeader(value: string): string[] {
  return value.split(SET_COOKIE_SEPARATOR);
}

function appendHeaderValue(result: Record<string, string>, name: string, value: string): void {
  const key = name.toLowerCase();
  const existing = result[key];
  if (existing === undefined) {
    result[key] = value;
    return;
  }
  result[key] =
    key === 'set-cookie' ? `${existing}${SET_COOKIE_SEPARATOR}${value}` : `${existing},${value}`;
}

export function normalizeHeaders(input: unknown): Record<string, string> {
  if (!isPlainObject(input) && !Array.isArray(input)) {
    return {};
  }

  const result: Record<string, string> = {};

  if (Array.isArray(input)) {
    for (const item of input) {
      if (!isPlainObject(item)) {
        continue;
      }
      const { name, value } = item as { name?: unknown; value?: unknown };
      if (typeof name === 'string' && value !== undefined) {
        appendHeaderValue(result, name, String(value));
      }
    }
    return result;
  }

  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    if (value === undefined || value === null) {
      continue;
    }

    if (Array.isArray(value)) {
      for (const item of value) {
        appendHeaderValue(result, key, String(item));
      }
      continue;
    }

    appendHeaderValue(result, key, String(value));
  }

  return result;
}

export function parseUrl(input: string): URL {
  try {
    return new URL(input);
  } catch {
    return new URL(input, DUMMY_BASE_URL);
  }
}

export function getPathWithoutTrailingSlash(pathname: string): string {
  if (pathname.length > 1 && pathname.endsWith('/')) {
    return pathname.slice(0, -1);
  }
  return pathname;
}

export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function compileOpenApiPath(pathTemplate: string): {
  regex: RegExp;
  params: string[];
  score: number;
} {
  const params: string[] = [];
  let score = 0;

  const absolutePath = pathTemplate.startsWith('/') ? pathTemplate : `/${pathTemplate}`;
  const normalizedPath = getPathWithoutTrailingSlash(absolutePath);
  const regexBody = normalizedPath
    .split('/')
    .map((segment) => {
      if (!segment) {
        return '';
      }

      // A segment may hold several parameters around literal text, as in
      // `/instances/{worldId}:{instanceId}`. Matching the whole segment as one
      // parameter would miss those, and treating it as a literal never matches.
      const paramMatches = [...segment.matchAll(/\{([^}]+)\}/g)];
      const paramsBefore = params.length;
      let compiled = '';
      let literalLength = 0;
      let offset = 0;

      for (const [paramIndex, paramMatch] of paramMatches.entries()) {
        const literal = segment.slice(offset, paramMatch.index);

        compiled += escapeRegex(literal);
        literalLength += literal.length;
        params.push(paramMatch[1]);
        offset = paramMatch.index + paramMatch[0].length;

        const nextParamMatch = paramMatches[paramIndex + 1];
        if (!nextParamMatch) {
          compiled += '([^/]+)';
          continue;
        }

        const separator = segment.slice(offset, nextParamMatch.index);
        compiled += separator ? `((?:(?!${escapeRegex(separator)})[^/])+)` : '([^/])';
      }

      const trailing = segment.slice(offset);
      compiled += escapeRegex(trailing);
      literalLength += trailing.length;

      if (params.length === paramsBefore) {
        score += 2;
      } else if (literalLength > 0) {
        // More specific than a bare parameter, less so than a whole literal.
        score += 1;
      }

      return compiled;
    })
    .join('/');

  return {
    regex: new RegExp(`^${regexBody || '/'}$`),
    params,
    score,
  };
}

export function parseJsonBodyIfPresent(
  contentType: string | undefined,
  bodyText: string | undefined
): unknown {
  if (!bodyText) {
    return undefined;
  }

  if (!isJsonMime(contentType)) {
    return undefined;
  }

  try {
    return JSON.parse(bodyText);
  } catch {
    return undefined;
  }
}

export function normalizeContentType(contentType: string | undefined): string {
  if (!contentType) {
    return '';
  }

  return contentType.split(';')[0]?.trim().toLowerCase() ?? '';
}

// The whitespace around `;` is optional in a content type, and the case does not matter.
export function toComparableContentType(contentType: string): string {
  return contentType
    .split(';')
    .map((part) => part.trim())
    .join(';')
    .toLowerCase();
}

export function isJsonMime(contentType: string | undefined): boolean {
  const mime = normalizeContentType(contentType);
  return mime === 'application/json' || mime.endsWith('+json');
}

export function pickSchemaByMime(
  contentMap: Record<string, unknown>,
  contentType: string | undefined
): unknown | undefined {
  const mediaTypes = Object.keys(contentMap);
  // A content key can have parameters, such as `application/json; charset=utf-8`,
  // so after the exact key, a key matches by its media type alone.
  const findByMediaType = (mediaType: string) =>
    mediaTypes.find((key) => normalizeContentType(key) === mediaType);
  const requestedMime = normalizeContentType(contentType);

  if (!contentType || !requestedMime) {
    const key = findByMediaType('application/json') ?? findByMediaType('*/*');
    return key === undefined ? undefined : contentMap[key];
  }

  // The loader writes every content key with `toComparableContentType`.
  const exactSchema = contentMap[toComparableContentType(contentType)];
  if (exactSchema !== undefined) {
    return exactSchema;
  }

  const [type, subtype] = requestedMime.split('/');
  const key =
    findByMediaType(requestedMime) ??
    (type && subtype ? findByMediaType(`${type}/*`) : undefined) ??
    findByMediaType('*/*');

  return key === undefined ? undefined : contentMap[key];
}

export interface HeaderIgnoreList {
  names: Set<string>;
  prefixes: string[];
}

/**
 * Turn user-supplied ignore patterns into an exact-name set and a prefix list.
 * A pattern ending in `*` (for example `x-consumer-*`) matches every header that
 * starts with the text before the `*`; anything else is an exact header name.
 */
export function parseHeaderIgnoreList(patterns: string[]): HeaderIgnoreList {
  const names = new Set<string>();
  const prefixes: string[] = [];
  for (const pattern of patterns) {
    const normalized = pattern.trim().toLowerCase();
    if (normalized.length === 0) {
      continue;
    }
    if (normalized.endsWith('*')) {
      prefixes.push(normalized.slice(0, -1));
    } else {
      names.add(normalized);
    }
  }
  return { names, prefixes };
}

export function shouldIgnoreHeaderAsUndocumented(
  headerName: string,
  extraIgnored?: HeaderIgnoreList
): boolean {
  const normalizedHeaderName = headerName.toLowerCase();
  if (normalizedHeaderName.startsWith(':')) {
    return true;
  }

  if (
    IGNORED_UNDOCUMENTED_HEADERS.has(normalizedHeaderName) ||
    IGNORED_UNDOCUMENTED_HEADER_PREFIXES.some((prefix) => normalizedHeaderName.startsWith(prefix))
  ) {
    return true;
  }

  if (extraIgnored) {
    return (
      extraIgnored.names.has(normalizedHeaderName) ||
      extraIgnored.prefixes.some((prefix) => normalizedHeaderName.startsWith(prefix))
    );
  }

  return false;
}

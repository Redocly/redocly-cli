import { isPlainObject } from '@redocly/openapi-core';

// Without an Encoding Object, OpenAPI repeats the name of an array property for each item,
// and serializes an object, or an array inside an array, as JSON.
export function encodeFormFields(fields: Record<string, unknown>): string {
  return new URLSearchParams(
    Object.entries(fields).flatMap(([name, value]) =>
      (Array.isArray(value) ? value : [value]).map((item) => [
        name,
        isPlainObject(item) || Array.isArray(item) ? JSON.stringify(item) : String(item),
      ])
    )
  ).toString();
}

const RESERVED_CHARS = ":/?#[]@!$&'()*+,;=";
const EXPLICITLY_ENCODED_CHARS = new Set(['!', "'", '(', ')', '*']);

function toPercentEncoded(char: string): string {
  if (EXPLICITLY_ENCODED_CHARS.has(char)) {
    return `%${char.charCodeAt(0).toString(16).toUpperCase()}`;
  }
  return encodeURIComponent(char);
}

/**
 * Encodes a query or path parameter value for the URL.
 * @param allowReserved – when true, reserved chars (:/?#[]@!$&'()*+,;=) stay unencoded (RFC 3986).
 */
export function encodeURIValue(value: string, allowReserved = false): string {
  let encodedValue = encodeURIComponent(value).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`
  );
  if (!allowReserved) return encodedValue;

  const RESERVED_PERCENT_MAP = [...RESERVED_CHARS].map((char) => ({
    char,
    encoded: toPercentEncoded(char),
  }));

  for (const { char, encoded } of RESERVED_PERCENT_MAP) {
    encodedValue = encodedValue.split(encoded).join(char);
  }
  return encodedValue;
}

/**
 * Prepares the value of a path parameter for the URL.
 * The items of an array are joined with a comma, as `style: simple` does.
 * `/`, `?`, and `#` are always encoded, because OpenAPI does not allow them unescaped in a path value.
 */
export function encodePathValue(value: unknown, allowReserved = false): string {
  return (Array.isArray(value) ? value : [value])
    .map((item) =>
      encodeURIValue(String(item), allowReserved)
        .replaceAll('/', '%2F')
        .replaceAll('?', '%3F')
        .replaceAll('#', '%23')
    )
    .join(',');
}

export function buildQueryString(
  params: Array<{ name: string; value: string; allowReserved?: boolean }>
): string {
  return params
    .map(
      (p) => `${encodeURIComponent(p.name)}=${encodeURIValue(p.value, p.allowReserved === true)}`
    )
    .join('&');
}

/** Returns the media type without its parameters, such as `; charset=utf-8`. */
export function getMediaType(contentType: string): string {
  return contentType.split(';')[0].trim().toLowerCase();
}

export function isJsonContentType(contentType: string) {
  return /^application\/([a-z0-9.-]+\+)?json$/.test(contentType);
}

export function isFormUrlencoded(mediaType: string): boolean {
  return getMediaType(mediaType) === 'application/x-www-form-urlencoded';
}

/**
 * Prepares the value of a `querystring` parameter for the URL.
 * @param mediaType – the media type the API description gives to the query string.
 * A value without a described media type, or in `application/x-www-form-urlencoded`, is a ready query string:
 * only `#` is encoded, because it would start the URL fragment and cut the query short.
 * Any other media type is percent-encoded as a whole.
 */
export function encodeQuerystring(value: string, mediaType?: string): string {
  return !mediaType || isFormUrlencoded(mediaType)
    ? value.replaceAll('#', '%23')
    : encodeURIValue(value);
}

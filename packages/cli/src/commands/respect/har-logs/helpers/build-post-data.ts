import { buildHeaders } from './build-headers.js';

/**
 * The HAR `postData` entry for a request body.
 *
 * Without this the capture records the request line and headers but not what
 * was sent, so anything reading the HAR back — `drift`'s request-body
 * validation, for one — silently has nothing to check.
 */
export type HarPostDataParam = {
  name: string;
  value?: string;
  fileName?: string;
  contentType?: string;
};

export function buildPostData(
  body: unknown,
  headers: any = {}
): { mimeType?: string; text?: string; params?: HarPostDataParam[] } {
  if (isFormData(body)) {
    const params = formDataParams(body);
    return params.length > 0 ? { mimeType: 'multipart/form-data', params } : {};
  }

  const text = serializeBody(body);
  if (text === undefined || text === '') return {};

  // Via `buildHeaders`, so every shape a request can carry its headers in is
  // handled the same way here as it is for the entry's `headers` list.
  const contentTypeValue = buildHeaders(headers).find(
    ({ name }) => String(name).toLowerCase() === 'content-type'
  )?.value;
  const contentType = Array.isArray(contentTypeValue)
    ? contentTypeValue.join(',')
    : contentTypeValue;
  const fallbackMimeType =
    body instanceof URLSearchParams
      ? 'application/x-www-form-urlencoded;charset=UTF-8'
      : 'application/octet-stream';
  return {
    mimeType: typeof contentType === 'string' ? contentType : fallbackMimeType,
    text,
  };
}

/**
 * Matched by tag rather than `instanceof`, because the CLI bundle can carry a
 * `FormData` implementation other than the global one.
 */
function isFormData(body: unknown): body is FormData {
  return Object.prototype.toString.call(body) === '[object FormData]';
}

/**
 * The fields of a multipart body as HAR `params`. Iterating the entries does not
 * consume the body, and a file contributes its name and type, never its bytes.
 */
function formDataParams(body: FormData): HarPostDataParam[] {
  const params: HarPostDataParam[] = [];
  for (const [name, value] of body.entries()) {
    if (typeof value === 'string') {
      params.push({ name, value });
    } else {
      params.push({
        name,
        fileName: value.name,
        contentType: value.type || 'application/octet-stream',
      });
    }
  }
  return params;
}

/** Only bodies that are already text; a stream or binary body is left out. */
function serializeBody(body: unknown): string | undefined {
  if (typeof body === 'string') return body;
  if (body instanceof URLSearchParams) return body.toString();

  return undefined;
}

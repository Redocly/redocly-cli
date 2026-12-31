import { HandledError } from '@redocly/openapi-core';

export function parseHeaders(rawHeaders: string[] = []): Record<string, string> {
  const headers: Record<string, string> = {};
  for (const rawHeader of rawHeaders) {
    const separatorIndex = rawHeader.indexOf(':');
    if (separatorIndex === -1) {
      throw new HandledError(`Invalid header "${rawHeader}". Use the "Name: value" format.`);
    }
    const name = rawHeader.slice(0, separatorIndex).trim();
    const value = rawHeader.slice(separatorIndex + 1).trim();
    if (!name || !value) {
      throw new HandledError(`Invalid header "${rawHeader}". Use the "Name: value" format.`);
    }
    headers[name] = value;
  }
  return headers;
}

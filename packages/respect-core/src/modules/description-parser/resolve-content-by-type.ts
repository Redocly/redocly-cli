import type { Oas3MediaType } from '@redocly/openapi-core';

import { getMediaType } from '../../utils/url-encoding.js';

export function contentTypeMatchesPattern(contentType: string, pattern: string): boolean {
  const normalizedPattern = getMediaType(pattern);
  const normalizedContentType = getMediaType(contentType);

  if (normalizedPattern === '*/*') return true;
  if (normalizedPattern === normalizedContentType) return true;

  const [patternType, patternSubtype] = normalizedPattern.split('/');
  const [actualType, actualSubtype] = normalizedContentType.split('/');

  if (patternType === '*') {
    return patternSubtype === '*' || patternSubtype === actualSubtype;
  }

  if (patternSubtype === '*') {
    return patternType === actualType;
  }

  return false;
}

// Pass the full content type: a key with the same parameters wins over the other keys of its media type.
export function resolveContentByType(
  content: Record<string, Oas3MediaType> | undefined,
  contentType: string
): Oas3MediaType | undefined {
  if (!content) return undefined;
  const exactKey = Object.keys(content).find(
    (key) => toComparableContentType(key) === toComparableContentType(contentType)
  );
  if (exactKey) return content[exactKey];

  // The most specific media type applies: `application/*` wins over `*/*`.
  const [mostSpecificPattern] = Object.keys(content)
    .filter((pattern) => contentTypeMatchesPattern(contentType, pattern))
    .sort((left, right) => left.split('*').length - right.split('*').length);

  return content[mostSpecificPattern];
}

// The whitespace around `;` is optional in a content type, and the case does not matter.
function toComparableContentType(contentType: string): string {
  return contentType
    .split(';')
    .map((part) => part.trim())
    .join(';')
    .toLowerCase();
}

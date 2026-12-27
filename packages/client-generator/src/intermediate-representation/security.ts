import type { Oas3SecurityRequirement, Oas3SecurityScheme } from '@redocly/openapi-core';

import { reportFinding } from '../findings.js';
import type { SecuritySchemeModel } from './model.js';

/** The scheme as the client can send it, or `undefined` for one it cannot, such as `mutualTLS`. */
export function shapeSecurityScheme(
  key: string,
  scheme: Oas3SecurityScheme
): SecuritySchemeModel | undefined {
  const { type } = scheme;
  if (type === 'oauth2' || type === 'openIdConnect') return { kind: 'bearer', key };
  if (type === 'http' && (scheme.scheme ?? '').toLowerCase() === 'bearer') {
    return { kind: 'bearer', key };
  }
  if (type === 'http' && (scheme.scheme ?? '').toLowerCase() === 'basic') {
    return { kind: 'basic', key };
  }
  if (type !== 'apiKey' || typeof scheme.name !== 'string') return undefined;
  if (scheme.in === 'header') return { kind: 'apiKeyHeader', key, headerName: scheme.name };
  if (scheme.in === 'query') return { kind: 'apiKeyQuery', key, paramName: scheme.name };
  if (scheme.in === 'cookie') {
    reportFinding({
      kind: 'browser-unsupported',
      message:
        `security scheme "${key}" sends its credential in the Cookie header, ` +
        `which browsers ignore — cookie auth works only in server-side clients.`,
      operations: [],
    });
    return { kind: 'apiKeyCookie', key, cookieName: scheme.name };
  }
  return undefined;
}

/**
 * The alternatives the client can satisfy, each a set of scheme keys that go together.
 * The runtime applies the first one whose credentials are all configured. `{}`, which marks
 * optional auth, and an alternative with a scheme the client cannot send are left out.
 */
export function resolveOperationSecurity(
  requirements: Oas3SecurityRequirement[] | undefined,
  injectable: Set<string>
): string[][] {
  if (!requirements) return [];

  const alternatives: string[][] = [];
  for (const requirement of requirements) {
    const keys = Object.keys(requirement);
    if (keys.length === 0) continue;
    if (keys.every((key) => injectable.has(key))) {
      alternatives.push([...new Set(keys)]);
    }
  }
  return alternatives;
}

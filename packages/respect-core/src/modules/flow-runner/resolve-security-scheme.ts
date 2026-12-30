import type { Oas3SecurityScheme } from '@redocly/openapi-core';

import type { ExtendedSecurity, TestContext } from '../../types.js';
import type { OperationDetails } from '../description-parser/get-operation-from-description.js';

export function resolveSecurityScheme({
  ctx,
  security,
  operation,
}: {
  ctx: TestContext;
  security: ExtendedSecurity;
  operation?: OperationDetails & { securitySchemes?: Record<string, Oas3SecurityScheme> };
}): Oas3SecurityScheme | undefined {
  if ('scheme' in security && security.scheme) {
    return security.scheme;
  }

  if (!('schemeName' in security) || !security.schemeName) {
    return undefined;
  }

  const { schemeName } = security;

  if (typeof schemeName === 'string' && schemeName.startsWith('$sourceDescriptions.')) {
    const [_, sourceName, schemeKey] = schemeName.split('.');
    const sourceDescription = sourceName && ctx.$sourceDescriptions[sourceName];
    const schemes = sourceDescription?.components?.securitySchemes;

    return schemeKey && schemes ? schemes[schemeKey] : undefined;
  }

  return operation?.securitySchemes?.[schemeName];
}

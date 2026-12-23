import { BaseResolver } from '@redocly/openapi-core';

import type { SourceDescription, TestContext } from '../../types.js';

// The location the description is loaded from. It is the same in every Arazzo file that uses the description.
export function resolveSourceDescriptionUrl(
  sourceDescription: SourceDescription,
  ctx: TestContext
): string {
  const { externalRefResolver = new BaseResolver(), filePath } = ctx.options;

  return externalRefResolver.resolveExternalRef(filePath, sourceDescription.url);
}

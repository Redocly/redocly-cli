import { BaseResolver, isAbsoluteUrl, isFileUrl } from '@redocly/openapi-core';
import * as url from 'node:url';

import type { ExtendedOperation, SourceDescription, TestContext } from '../../types.js';
import { getValueFromContext } from '../context-parser/index.js';
import { resolveSourceDescriptionUrl, type OperationDetails } from '../description-parser/index.js';
import { evaluateRuntimeExpressionPayload } from '../runtime-expressions/evaluate.js';
import { formatCliInputs } from './inputs/index.js';

export type GetServerUrlInput = {
  ctx: TestContext;
  descriptionName?: string;
  openapiOperation?: (OperationDetails & Record<string, any>) | undefined;
  xOperation?: ExtendedOperation;
};

export type ServerObject = {
  url: string;
  description?: string;
  variables?: Record<
    string,
    {
      default: string;
      enum?: string[];
      description?: string;
    }
  >;
};

// oxlint-disable-next-line sonarjs/cognitive-complexity
export function getServerUrl({
  ctx,
  descriptionName,
  openapiOperation,
  xOperation,
}: GetServerUrlInput): { url: string } | undefined {
  if (!descriptionName && xOperation?.url) {
    const resolvedUrl = evaluateRuntimeExpressionPayload({
      payload: xOperation?.url,
      context: ctx,
      logger: ctx.options.logger,
    });

    return { url: resolvedUrl };
  }

  const sourceDescription = ctx.sourceDescriptions?.find((sd) => sd.name === descriptionName);

  // Handle server overrides from command line `server` option
  if (ctx.options?.server && descriptionName) {
    const serverOverride = getServerOverride(ctx, descriptionName, sourceDescription);
    if (serverOverride) {
      return { url: serverOverride };
    }
  }

  if (
    sourceDescription &&
    sourceDescription.type === 'openapi' &&
    sourceDescription['x-serverUrl']
  ) {
    if (sourceDescription['x-serverUrl'].startsWith('http')) {
      return {
        url: sourceDescription['x-serverUrl'],
      };
    }

    const serverIndexInDescription = sourceDescription['x-serverUrl'].startsWith('$servers.')
      ? sourceDescription['x-serverUrl'].split('.')[1]
      : undefined;

    if (!serverIndexInDescription) {
      return undefined;
    }

    const serverObject = getValueFromContext({
      value: `$sourceDescriptions.${descriptionName}.servers.${serverIndexInDescription}`,
      ctx,
      logger: ctx.options.logger,
    }) as ServerObject;

    return resolveOpenApiServerUrlWithVariables(serverObject);
  }

  if (openapiOperation?.servers?.[0]) {
    const activeSourceDescription = ctx.sourceDescriptions?.find(
      (sd) => sd.name === openapiOperation.sourceDescriptionName
    );
    let serverUrlOverride;

    if (ctx.sourceDescriptions?.length === 1 && ctx.sourceDescriptions[0]) {
      serverUrlOverride =
        'x-serverUrl' in ctx.sourceDescriptions[0]
          ? ctx.sourceDescriptions[0]['x-serverUrl']
          : undefined;
    } else if (activeSourceDescription) {
      serverUrlOverride =
        'x-serverUrl' in activeSourceDescription
          ? activeSourceDescription['x-serverUrl']
          : undefined;
    }

    return serverUrlOverride
      ? { url: serverUrlOverride }
      : resolveOpenApiServerUrlWithVariables(openapiOperation.servers[0]);
  }

  if (!descriptionName && ctx?.sourceDescriptions && ctx.sourceDescriptions.length === 1) {
    const sourceDescription = ctx.sourceDescriptions[0];

    if ('x-serverUrl' in sourceDescription && sourceDescription['x-serverUrl']) {
      return { url: sourceDescription['x-serverUrl'] };
    } else {
      return (
        resolveOpenApiServerUrlWithVariables(
          ctx.$sourceDescriptions[sourceDescription.name]?.servers[0]
        ) || undefined
      );
    }
  }

  if (
    !descriptionName ||
    !ctx.$sourceDescriptions ||
    !ctx.$sourceDescriptions[descriptionName] ||
    !ctx.$sourceDescriptions[descriptionName]?.servers?.length
  ) {
    return undefined;
  }

  // Get first available server url from the description
  return resolveOpenApiServerUrlWithVariables(
    ctx.$sourceDescriptions[descriptionName].servers?.[0]
  );
}

// The location of a description wins over its name, because another Arazzo file can give the same
// name to a different API.
function getServerOverride(
  ctx: TestContext,
  descriptionName: string,
  sourceDescription: SourceDescription | undefined
): string | undefined {
  const serverOverrides = formatCliInputs(ctx.options.server);
  const location = sourceDescription && resolveSourceDescriptionUrl(sourceDescription, ctx);
  const locationKey =
    location && Object.keys(serverOverrides).find((key) => isLocation(key, location, ctx));

  return serverOverrides[locationKey || descriptionName];
}

export function isLocation(key: string, location: string, ctx: TestContext): boolean {
  if (key === location) {
    return true;
  }
  // Only a local file has a path, and a browser has no working directory to resolve one from.
  const filePath = isFileUrl(location) ? url.fileURLToPath(location) : location;
  if (isAbsoluteUrl(filePath)) {
    return false;
  }
  const { externalRefResolver = new BaseResolver() } = ctx.options;

  return externalRefResolver.resolveExternalRef(null, key) === filePath;
}

function resolveOpenApiServerUrlWithVariables(server?: ServerObject) {
  if (!server) {
    return undefined;
  }
  return {
    url: server.url,
    parameters: Object.entries(server.variables || {})
      .map(([key, value]) => ({
        in: 'path',
        name: key,
        value: value.default,
      }))
      .filter(({ value }) => !!value),
  };
}

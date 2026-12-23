import { parsePointer } from '@redocly/openapi-core';
import { red } from 'colorette';
import JsonPointerLib from 'json-pointer';

import type { SourceDescription } from '../../types.js';
import type { OperationDetails } from './get-operation-from-description.js';

export function getOperationByPath(
  operationPath: string,
  descriptionDetails: {
    $sourceDescriptions: any;
    sourceDescriptions: SourceDescription[] | undefined;
  }
): (OperationDetails & Record<string, string>) | undefined {
  const { $sourceDescriptions, sourceDescriptions } = descriptionDetails;
  const [basePath, fragmentIdentifier] = operationPath.split('#');

  if (!sourceDescriptions) {
    throw new Error(`Missing described sourceDescriptions`);
  }

  const descriptionName = sourceDescriptions.find((sourceDescription) => {
    if (sourceDescription.type === 'openapi' || sourceDescription.type === 'arazzo') {
      if (basePath.includes('$sourceDescriptions.')) {
        const [, sourceDescriptionName] = basePath.split('.');
        return sourceDescription.name === sourceDescriptionName;
      }
      return 'url' in sourceDescription && sourceDescription.url === basePath;
    }
    return false;
  })?.name;

  if (!descriptionName) {
    throw new Error(
      `Unknown operationPath ${red(operationPath)}. API description ${red(
        basePath
      )} is not listed in 'sourceDescriptions' workflow section.`
    );
  }

  const description = $sourceDescriptions[descriptionName] || {};
  const securitySchemes = description?.components?.securitySchemes;

  // By RFC 6901, `iced%20tea` in a URI fragment means the key `iced tea`, and the key `iced%20tea` is written
  // as `iced%2520tea`. Respect deviates on purpose and looks up the pointer as written first, because existing
  // files name such a key without encoding it.
  const pointerAsWritten = JsonPointerLib.parse(fragmentIdentifier);
  const pointer = JsonPointerLib.has(description, pointerAsWritten.slice(0, 2))
    ? pointerAsWritten
    : parsePointer(fragmentIdentifier);
  const [prop, path, method] = pointer;

  if (prop !== 'paths') {
    throw new Error(
      `Invalid fragment identifier: ${fragmentIdentifier} at operationPath ${red(operationPath)}.`
    );
  }

  const { servers } = description;
  const operation = JsonPointerLib.get(description, pointer) || ({} as OperationDetails);
  const pathItemObject =
    JsonPointerLib.get(description, JsonPointerLib.compile(['paths', path])) ||
    ({} as OperationDetails);

  // FIXME: use servers from path level
  return {
    servers: pathItemObject.servers || servers, // use servers from path level if exists
    ...operation, // operation level servers override path level or global servers
    pathParameters: pathItemObject.parameters || [],
    path,
    method,
    descriptionName,
    securitySchemes,
  };
}

import { isAbsoluteUrl, parsePointer, type Location } from '../../ref-utils.js';
import type { Oas3Link, Oas3Operation } from '../../typings/openapi.js';
import type { Oas3Rule } from '../../visitors.js';
import type { UserContext } from '../../walk.js';

const reference = 'https://redocly.com/docs/cli/rules/oas/spec-no-invalid-link-operations';
const httpMethods = new Set(['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace']);

type PendingOperationId = { operationId: string; location: Location };

function isPathItemPointer(segments: string[], specVersion: UserContext['specVersion']) {
  if (
    segments.length === 2 &&
    (segments[0] === 'paths' || (specVersion !== 'oas3_0' && segments[0] === 'webhooks'))
  ) {
    return true;
  }

  if (
    specVersion !== 'oas3_0' &&
    segments.length === 3 &&
    segments[0] === 'components' &&
    segments[1] === 'pathItems'
  ) {
    return true;
  }

  return segments.some(
    (segment, index) =>
      segment === 'callbacks' && segments.length === index + 3 && index + 2 < segments.length
  );
}

function pointsToOperation(pointer: string, specVersion: UserContext['specVersion']) {
  const segments = parsePointer(pointer.replace(/^#\/?/, ''));
  const method = segments.at(-1);

  if (method === 'query' && specVersion === 'oas3_2') {
    return isPathItemPointer(segments.slice(0, -1), specVersion);
  }

  if (method && httpMethods.has(method)) {
    return isPathItemPointer(segments.slice(0, -1), specVersion);
  }

  if (specVersion === 'oas3_2' && segments.at(-2) === 'additionalOperations') {
    return isPathItemPointer(segments.slice(0, -2), specVersion);
  }

  return false;
}

export const SpecNoInvalidLinkOperations: Oas3Rule = () => {
  const operationIds = new Set<string>();
  const pendingOperationIds: PendingOperationId[] = [];

  return {
    Root: {
      leave(_root, { report }: UserContext) {
        for (const { operationId, location } of pendingOperationIds) {
          if (!operationIds.has(operationId)) {
            report({
              message: `Link operationId \`${operationId}\` does not match any operation in the API description.`,
              location: location.child('operationId'),
              reference,
            });
          }
        }
      },
    },
    Operation(operation: Oas3Operation) {
      if (operation.operationId) operationIds.add(operation.operationId);
    },
    Link(link: Oas3Link, ctx: UserContext) {
      const hasOperationRef = typeof link.operationRef === 'string';
      const hasOperationId = typeof link.operationId === 'string';

      if (!hasOperationRef && !hasOperationId) {
        ctx.report({
          message: 'A Link Object must specify either `operationRef` or `operationId`.',
          location: ctx.location,
          reference,
        });
        return;
      }

      if (hasOperationRef && hasOperationId) {
        ctx.report({
          message: '`operationRef` and `operationId` are mutually exclusive.',
          location: ctx.location.child('operationId'),
          reference,
        });
        return;
      }

      if (typeof link.operationId === 'string') {
        pendingOperationIds.push({ operationId: link.operationId, location: ctx.location });
        return;
      }

      const operationRef = link.operationRef;
      if (typeof operationRef !== 'string') return;
      if (isAbsoluteUrl(operationRef)) return;

      const resolved = ctx.resolve<Oas3Operation>({ $ref: operationRef });
      if (
        resolved.node !== undefined &&
        !pointsToOperation(resolved.location.pointer, ctx.specVersion)
      ) {
        ctx.report({
          message: '`operationRef` must point to an Operation Object.',
          location: ctx.location.child('operationRef'),
          reference,
        });
      } else if (
        resolved.node !== undefined &&
        pointsToOperation(resolved.location.pointer, ctx.specVersion) &&
        typeof resolved.node.operationId === 'string'
      ) {
        operationIds.add(resolved.node.operationId);
      }
    },
  };
};

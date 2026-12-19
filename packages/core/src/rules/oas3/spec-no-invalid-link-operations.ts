import { isRelativeUriReference, type Location } from '../../ref-utils.js';
import type { Oas3Link, Oas3Operation } from '../../typings/openapi.js';
import type { Oas3Rule } from '../../visitors.js';
import type { UserContext } from '../../walk.js';

const reference = 'https://redocly.com/docs/cli/rules/oas/spec-no-invalid-link-operations';

export const SpecNoInvalidLinkOperations: Oas3Rule = () => {
  const operationIds = new Set<string>();
  const linkOperationIds: { operationId: string; location: Location }[] = [];

  return {
    Root: {
      leave(_root, { report }: UserContext) {
        for (const { operationId, location } of linkOperationIds) {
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
    Link(link: Oas3Link, { report, location, resolve }: UserContext) {
      if (link.operationRef === undefined && link.operationId === undefined) {
        report({
          message: 'A Link Object must specify either `operationRef` or `operationId`.',
          location,
          reference,
        });
      } else if (link.operationRef !== undefined && link.operationId !== undefined) {
        report({
          message: '`operationRef` and `operationId` are mutually exclusive.',
          location: location.child('operationId'),
          reference,
        });
      } else if (typeof link.operationId === 'string') {
        linkOperationIds.push({ operationId: link.operationId, location });
      } else if (isRelativeUriReference(link.operationRef)) {
        const resolved = resolve({ $ref: link.operationRef });
        if (resolved.node === undefined) {
          report({
            message: `Can't resolve operationRef \`${link.operationRef}\`${resolved.error ? ': ' + resolved.error.message : ''}.`,
            location: location.child('operationRef'),
            reference,
          });
        }
      }
    },
  };
};

import type { Oas3PathItem } from '../../typings/openapi.js';
import type { Oas3Rule } from '../../visitors.js';
import type { UserContext } from '../../walk.js';

const methodsWithOwnField = [
  'GET',
  'PUT',
  'POST',
  'DELETE',
  'OPTIONS',
  'HEAD',
  'PATCH',
  'TRACE',
  'QUERY',
];

export const SpecNoInvalidAdditionalOperations: Oas3Rule = () => {
  return {
    PathItem(pathItem: Oas3PathItem, { report, location }: UserContext) {
      for (const method of Object.keys(pathItem.additionalOperations ?? {})) {
        if (methodsWithOwnField.includes(method)) {
          report({
            message: `The \`${method}\` operation must be defined in the \`${method.toLowerCase()}\` field, not in \`additionalOperations\`.`,
            location: location.child(['additionalOperations', method]).key(),
            reference:
              'https://redocly.com/docs/cli/rules/oas/spec-no-invalid-additionalOperations',
          });
        }
      }
    },
  };
};

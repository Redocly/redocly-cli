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
    // fixed fields are lowercase, so an uppercase method key comes from additionalOperations
    Operation(_operation, { key, report, rawLocation }: UserContext) {
      if (typeof key === 'string' && methodsWithOwnField.includes(key)) {
        report({
          message: `The \`${key}\` operation must be defined in the \`${key.toLowerCase()}\` field, not in \`additionalOperations\`.`,
          location: rawLocation.key(),
          reference: 'https://redocly.com/docs/cli/rules/oas/spec-no-invalid-additionalOperations',
        });
      }
    },
  };
};

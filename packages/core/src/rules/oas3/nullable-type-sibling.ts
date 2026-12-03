import { isPlainObject } from '../../utils/is-plain-object.js';
import type { Oas3Rule, Oas3Visitor } from '../../visitors.js';

export const NullableTypeSibling: Oas3Rule = (): Oas3Visitor => {
  return {
    Schema: {
      leave(schema, ctx) {
        // the walker also visits boolean schemas (valid since OAS 3.1), which have nothing to check
        if (!isPlainObject(schema)) return;

        if ('nullable' in schema && !('type' in schema)) {
          ctx.report({
            message: `The \`type\` field must be defined when the \`nullable\` field is used.`,
            location: ctx.location.child(['nullable']),
            reference: 'https://redocly.com/docs/cli/rules/oas/nullable-type-sibling',
          });
        }
      },
    },
  };
};

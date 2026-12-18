import type { DocumentNode } from 'graphql';

import type { GraphqlRule, GraphqlUserContext } from '../../graphql/visitor.js';

export const Struct: GraphqlRule = () => {
  return {
    Document: {
      enter: (_node: DocumentNode, ctx: GraphqlUserContext) => {
        for (const error of ctx.schemaErrors) {
          const loc = error.locations?.[0];
          ctx.report({
            message: error.message,
            node: error.nodes?.[0],
            loc: loc ? { start: { line: loc.line, col: loc.column } } : undefined,
          });
        }
      },
    },
  };
};

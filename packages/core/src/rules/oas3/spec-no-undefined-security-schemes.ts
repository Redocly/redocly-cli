import type { Oas3Rule } from '../../visitors.js';
import { createUndefinedSecuritySchemesVisitor } from '../common/utils/undefined-security-schemes.js';

const reference = 'https://redocly.com/docs/cli/rules/oas/spec-no-undefined-security-schemes';

export const SpecNoUndefinedSecuritySchemes: Oas3Rule = () => {
  const undefinedSecuritySchemes = createUndefinedSecuritySchemesVisitor(reference);

  return {
    Root: {
      leave(_root, ctx) {
        undefinedSecuritySchemes.report(ctx);
      },
    },
    NamedSecuritySchemes: undefinedSecuritySchemes.NamedSecuritySchemes,
    SecurityRequirement: undefinedSecuritySchemes.SecurityRequirement,
  };
};

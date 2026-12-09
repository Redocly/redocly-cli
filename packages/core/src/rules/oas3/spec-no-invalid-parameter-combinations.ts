import type { Oas3Header, Oas3Parameter } from '../../typings/openapi.js';
import type { Oas3Rule } from '../../visitors.js';
import type { UserContext } from '../../walk.js';

const reference = 'https://redocly.com/docs/cli/rules/oas/spec-no-invalid-parameter-combinations';

const mutuallyExclusiveFields = [
  ['schema', 'content'],
  ['example', 'examples'],
] as const;

function reportMutuallyExclusiveFields(
  node: Oas3Parameter | Oas3Header,
  objectName: 'Parameter' | 'Header',
  { report, location }: UserContext
) {
  for (const [reportedField, conflictingField] of mutuallyExclusiveFields) {
    if (node[reportedField] !== undefined && node[conflictingField] !== undefined) {
      report({
        message: `The \`${reportedField}\` and \`${conflictingField}\` fields of a ${objectName} Object are mutually exclusive.`,
        location: location.child(reportedField).key(),
        reference,
      });
    }
  }
}

export const SpecNoInvalidParameterCombinations: Oas3Rule = () => {
  return {
    Parameter(parameter: Oas3Parameter, ctx: UserContext) {
      reportMutuallyExclusiveFields(parameter, 'Parameter', ctx);

      if (parameter.in !== 'path') return;

      if (parameter.required !== true) {
        ctx.report({
          message: 'A path parameter must have `required: true`.',
          location:
            parameter.required === undefined ? ctx.location : ctx.location.child('required'),
          reference,
        });
      }

      if (/[{}]/.test(parameter.name)) {
        ctx.report({
          message: 'The `name` of a path parameter must not contain `{` or `}`.',
          location: ctx.location.child('name'),
          reference,
        });
      }
    },
    Header(header: Oas3Header, ctx: UserContext) {
      reportMutuallyExclusiveFields(header, 'Header', ctx);
    },
  };
};

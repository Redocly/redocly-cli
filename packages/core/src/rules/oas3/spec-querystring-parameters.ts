import type { Location } from '../../ref-utils.js';
import type { Oas3Parameter, Referenced } from '../../typings/openapi.js';
import type { Oas3Rule } from '../../visitors.js';
import type { UserContext } from '../../walk.js';

type QueryState = {
  queryLocation?: Location;
  querystringLocation?: Location;
};

function countQuerystring(
  parameters: ReadonlyArray<Referenced<Oas3Parameter>>,
  { resolve }: UserContext
): number {
  return parameters.filter((parameter) => resolve(parameter).node?.in === 'querystring').length;
}

function reportIfMultipleQuerystring(querystringCount: number, ctx: UserContext) {
  const parametersLocation = ctx.location.child('parameters');
  if (querystringCount > 1) {
    ctx.report({
      message:
        'Parameters with `in: querystring` should be defined only once per path/operation parameter set.',
      location: parametersLocation,
      reference: 'https://redocly.com/docs/cli/rules/oas/spec-querystring-parameters',
    });
  }
}

function checkMixedUsage(
  parameter: Oas3Parameter,
  parameterLocation: Location,
  state: QueryState,
  ctx: UserContext
) {
  if (parameter.in === 'query') {
    if (state.querystringLocation) {
      ctx.report({
        message:
          'Parameters with `in: query` cannot be used together with `in: querystring` in the same operation/path parameter set.',
        location: parameterLocation,
        reference: 'https://redocly.com/docs/cli/rules/oas/spec-querystring-parameters',
      });
    }
    state.queryLocation ??= parameterLocation;
    return;
  }

  if (parameter.in === 'querystring') {
    if (state.queryLocation) {
      ctx.report({
        message:
          'Parameters with `in: querystring` cannot be used together with `in: query` in the same operation/path parameter set.',
        location: parameterLocation,
        reference: 'https://redocly.com/docs/cli/rules/oas/spec-querystring-parameters',
      });
    }
    state.querystringLocation ??= parameterLocation;
  }
}

const fieldsForUseWithSchema = ['schema', 'style', 'explode', 'allowReserved'] as const;

export const SpecQuerystringParameters: Oas3Rule = () => {
  let pathState: QueryState = {};
  let operationState: QueryState = {};
  let pathQuerystringCount = 0;

  return {
    Parameter(parameter: Oas3Parameter, ctx: UserContext) {
      if (parameter.in !== 'querystring') return;

      if (parameter.content === undefined) {
        ctx.report({
          message: 'Parameters with `in: querystring` must use the `content` field.',
          location: ctx.location,
          reference: 'https://redocly.com/docs/cli/rules/oas/spec-querystring-parameters',
        });
      }

      for (const field of fieldsForUseWithSchema) {
        if (parameter[field] !== undefined) {
          ctx.report({
            message: `The \`${field}\` field must not be used with \`in: querystring\`.`,
            location: ctx.location.child(field).key(),
            reference: 'https://redocly.com/docs/cli/rules/oas/spec-querystring-parameters',
          });
        }
      }
    },

    PathItem: {
      enter(pathItem, ctx: UserContext) {
        pathState = {};
        operationState = {};
        pathQuerystringCount = 0;

        reportIfMultipleQuerystring(countQuerystring(pathItem.parameters || [], ctx), ctx);
      },

      Parameter(parameter: Oas3Parameter, ctx: UserContext) {
        checkMixedUsage(parameter, ctx.location, pathState, ctx);
        if (parameter.in === 'querystring') {
          pathQuerystringCount += 1;
        }
      },

      Operation: {
        enter(operation, ctx: UserContext) {
          operationState = { ...pathState };

          const totalQuerystring =
            pathQuerystringCount + countQuerystring(operation.parameters || [], ctx);
          reportIfMultipleQuerystring(totalQuerystring, ctx);
        },

        Parameter(parameter: Oas3Parameter, ctx: UserContext) {
          checkMixedUsage(parameter, ctx.location, operationState, ctx);
        },
      },
    },
  };
};

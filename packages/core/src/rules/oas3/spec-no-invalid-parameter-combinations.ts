import type { Location } from '../../ref-utils.js';
import type { Oas3Header, Oas3Parameter } from '../../typings/openapi.js';
import type { Oas3Rule } from '../../visitors.js';
import type { UserContext } from '../../walk.js';

const reference = 'https://redocly.com/docs/cli/rules/oas/spec-no-invalid-parameter-combinations';
const HTTP_TOKEN = /^[0-9A-Za-z!#$%&'*+.^_`|~-]+$/;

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

function reportInvalidHeaderName(name: unknown, location: Location, { report }: UserContext) {
  if (typeof name === 'string' && !HTTP_TOKEN.test(name)) {
    report({
      message: `\`${name}\` is not a valid HTTP header name (RFC 9110 field-name token).`,
      location,
      reference,
    });
  }
}

function reportInvalidAllowReserved(parameter: Oas3Parameter, ctx: UserContext) {
  if (parameter.allowReserved === undefined) return;

  const location = ctx.location.child('allowReserved').key();
  if (parameter.content !== undefined) {
    ctx.report({
      message: '`allowReserved` can only be used with `schema`, not `content`.',
      location,
      reference,
    });
    return;
  }

  const legacy = ctx.specVersion === 'oas3_0' || ctx.specVersion === 'oas3_1';
  const applies = legacy
    ? parameter.in === 'query'
    : parameter.in !== 'header' && !(parameter.in === 'cookie' && parameter.style === 'cookie');

  if (!applies) {
    ctx.report({
      message: legacy
        ? '`allowReserved` only applies to parameters with `in: query`.'
        : '`allowReserved` only applies to `in`/`style` values that percent-encode (not `in: header` or `in: cookie` with `style: cookie`).',
      location,
      reference,
    });
  }
}

export const SpecNoInvalidParameterCombinations: Oas3Rule = () => {
  return {
    HeadersMap(headers: Record<string, Oas3Header>, ctx: UserContext) {
      for (const name of Object.keys(headers)) {
        reportInvalidHeaderName(name, ctx.location.child(name).key(), ctx);
      }
    },
    NamedHeaders(headers: Record<string, Oas3Header>, ctx: UserContext) {
      for (const name of Object.keys(headers)) {
        reportInvalidHeaderName(name, ctx.location.child(name).key(), ctx);
      }
    },
    Parameter(parameter: Oas3Parameter, ctx: UserContext) {
      reportMutuallyExclusiveFields(parameter, 'Parameter', ctx);
      if (parameter.in === 'header') {
        reportInvalidHeaderName(parameter.name, ctx.location.child('name'), ctx);
      }
      reportInvalidAllowReserved(parameter, ctx);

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

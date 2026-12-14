import type { Oas3Parameter } from '../../typings/openapi.js';
import type { Oas2Parameter } from '../../typings/swagger.js';
import type { Oas2Rule, Oas3Rule } from '../../visitors.js';
import type { UserContext } from '../../walk.js';

type Parameter = Oas2Parameter | Oas3Parameter;

type RequiredParameter = {
  name: string;
  in: string;
  methods?: string[];
  excludedPaths?: string[];
};

const isRequiredParameter = (parameter: Parameter, required: RequiredParameter) =>
  parameter.in === required.in &&
  (required.in === 'header'
    ? parameter.name?.toLowerCase() === required.name.toLowerCase()
    : parameter.name === required.name);

export const RequestContainsParameter: Oas3Rule | Oas2Rule = (options) => {
  const requiredParameters: RequiredParameter[] = options.parameters || [];
  if (!Array.isArray(requiredParameters)) {
    throw new Error('request-contains-parameter `parameters` option must be an array');
  }
  // A callback nests a path item in an operation, so each level keeps its own parameters.
  const pathItems: { path: string; parameters: Parameter[] }[] = [];
  const operations: { parameters: Parameter[] }[] = [];

  return {
    PathItem: {
      enter(_pathItem: object, { key }: UserContext) {
        pathItems.push({ path: `${key}`, parameters: [] });
      },
      leave() {
        pathItems.pop();
      },
      Parameter(parameter: Parameter) {
        pathItems.at(-1)!.parameters.push(parameter);
      },
      Operation: {
        enter() {
          operations.push({ parameters: [] });
        },
        Parameter(parameter: Parameter) {
          operations.at(-1)!.parameters.push(parameter);
        },
        leave(_operation: object, { key, report, location }: UserContext) {
          const pathItem = pathItems.at(-1)!;
          const parameters = [...pathItem.parameters, ...operations.pop()!.parameters];
          for (const required of requiredParameters) {
            if (
              (!required.methods ||
                required.methods.some(
                  (method) => method.toLowerCase() === `${key}`.toLowerCase()
                )) &&
              !required.excludedPaths?.includes(pathItem.path) &&
              !parameters.some((parameter) => isRequiredParameter(parameter, required))
            ) {
              report({
                message: `Operation must contain the "${required.name}" ${required.in} parameter.`,
                location: location.child('parameters').key(),
                reference: 'https://redocly.com/docs/cli/rules/oas/request-contains-parameter',
              });
            }
          }
        },
      },
    },
  };
};

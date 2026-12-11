import type { Location } from '../../ref-utils.js';
import type {
  Oas3Definition,
  Oas3_1Definition,
  Oas3_2Definition,
  Oas3Operation,
  Oas3PathItem,
} from '../../typings/openapi.js';
import type { Oas2Definition, Oas2Operation, Oas2PathItem } from '../../typings/swagger.js';
import type { Oas3Rule, Oas2Rule } from '../../visitors.js';
import type { UserContext } from '../../walk.js';
import { createUndefinedSecuritySchemesVisitor } from './utils/undefined-security-schemes.js';

type AnyOas3Definition = Oas3Definition | Oas3_1Definition | Oas3_2Definition;

export const SecurityDefined: Oas3Rule | Oas2Rule = (opts: {
  exceptions?: { path: string; methods?: string[] }[];
}) => {
  const undefinedSecuritySchemes = createUndefinedSecuritySchemesVisitor(
    'https://redocly.com/docs/cli/rules/oas/security-defined'
  );

  const operationsWithoutSecurity: Location[] = [];
  let eachOperationHasSecurity: boolean = true;
  let path: string | undefined;

  return {
    Root: {
      enter: undefinedSecuritySchemes.Root.enter,
      leave(root: Oas2Definition | AnyOas3Definition, { report, specVersion }: UserContext) {
        undefinedSecuritySchemes.report({ report, specVersion });

        if (root.security || eachOperationHasSecurity) {
          return;
        } else {
          for (const operationLocation of operationsWithoutSecurity) {
            report({
              message: `Every operation should have security defined on it or on the root level.`,
              location: operationLocation.key(),
              reference: 'https://redocly.com/docs/cli/rules/oas/security-defined',
            });
          }
        }
      },
    },
    SecurityScheme: undefinedSecuritySchemes.SecurityScheme,
    SecurityRequirement: undefinedSecuritySchemes.SecurityRequirement,
    PathItem: {
      enter(pathItem: Oas2PathItem | Oas3PathItem, { key }: UserContext) {
        path = key as string;
      },
      Operation(operation: Oas2Operation | Oas3Operation, { location, key }: UserContext) {
        const isException = opts.exceptions?.some(
          (item) =>
            item.path === path &&
            (!item.methods || item.methods?.some((method) => method.toLowerCase() === key))
        );
        if (!operation?.security && !isException) {
          eachOperationHasSecurity = false;
          operationsWithoutSecurity.push(location);
        }
      },
    },
  };
};

import { COMPONENT_NAME_CHARS } from '../../oas-types.js';
import { isMappingRef, type Location } from '../../ref-utils.js';
import { SECURITY_SCHEME_TYPES } from '../../types/oas3_1.js';
import type {
  Oas3Definition,
  Oas3_1Definition,
  Oas3_2Definition,
  Oas3Operation,
  Oas3PathItem,
  Oas3SecurityScheme,
} from '../../typings/openapi.js';
import type {
  Oas2Definition,
  Oas2Operation,
  Oas2PathItem,
  Oas2SecurityScheme,
} from '../../typings/swagger.js';
import type { Oas3Rule, Oas2Rule } from '../../visitors.js';
import type { UserContext } from '../../walk.js';
import { resolveSecuritySchemeUri } from '../utils.js';

type AnyOas3Definition = Oas3Definition | Oas3_1Definition | Oas3_2Definition;

const COMPONENT_NAME_PATTERN = new RegExp(`^[${COMPONENT_NAME_CHARS}]+$`);
// the characters that RFC 3986 allows in a URI reference
const URI_REFERENCE_PATTERN = /^[\w\-.~:/?#[\]@!$&'()*+,;=%]+$/;

export const SecurityDefined: Oas3Rule | Oas2Rule = (opts: {
  exceptions?: { path: string; methods?: string[] }[];
}) => {
  const referencedSchemes = new Map<
    string,
    {
      defined?: boolean;
      from: Location[];
    }
  >();

  const operationsWithoutSecurity: Location[] = [];
  let eachOperationHasSecurity: boolean = true;
  let path: string | undefined;

  return {
    Root: {
      leave(root: Oas2Definition | AnyOas3Definition, { report, specVersion }: UserContext) {
        for (const [name, scheme] of referencedSchemes.entries()) {
          if (scheme.defined) continue;
          // In OpenAPI 3.2, a name that cannot be a component name but can be a URI is the URI of a Security Scheme Object.
          // A URI that is not a reference to a file or to a part of it, such as a URN, cannot be resolved.
          if (
            specVersion === 'oas3_2' &&
            !COMPONENT_NAME_PATTERN.test(name) &&
            URI_REFERENCE_PATTERN.test(name) &&
            !isMappingRef(name)
          ) {
            continue;
          }
          for (const reportedFromLocation of scheme.from) {
            report({
              message: `There is no \`${name}\` security scheme defined.`,
              location: reportedFromLocation.key(),
              reference: 'https://redocly.com/docs/cli/rules/oas/security-defined',
            });
          }
        }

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
    SecurityScheme(_securityScheme: Oas2SecurityScheme | Oas3SecurityScheme, { key }: UserContext) {
      referencedSchemes.set(key.toString(), { defined: true, from: [] });
    },
    SecurityRequirement(requirements, ctx) {
      for (const requirement of Object.keys(requirements)) {
        const schemeByUri = resolveSecuritySchemeUri(requirement, ctx);
        if (schemeByUri && SECURITY_SCHEME_TYPES.includes(schemeByUri.node.type)) continue;
        const authScheme = referencedSchemes.get(requirement);
        const requirementLocation = ctx.location.child([requirement]);
        if (!authScheme) {
          referencedSchemes.set(requirement, { from: [requirementLocation] });
        } else {
          authScheme.from.push(requirementLocation);
        }
      }
    },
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

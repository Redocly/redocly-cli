import { COMPONENT_NAME_CHARS } from '../../../oas-types.js';
import type { Location } from '../../../ref-utils.js';
import type {
  Oas3Definition,
  Oas3_1Definition,
  Oas3_2Definition,
  Oas3SecurityRequirement,
  Oas3SecurityScheme,
} from '../../../typings/openapi.js';
import type {
  Oas2Definition,
  Oas2SecurityRequirement,
  Oas2SecurityScheme,
} from '../../../typings/swagger.js';
import type { UserContext } from '../../../walk.js';

type AnyOas3Definition = Oas3Definition | Oas3_1Definition | Oas3_2Definition;
type SecurityRequirement = Oas2SecurityRequirement | Oas3SecurityRequirement;
type SecurityScheme = Oas2SecurityScheme | Oas3SecurityScheme;

const COMPONENT_NAME_PATTERN = new RegExp(`^[${COMPONENT_NAME_CHARS}]+$`);
const URI_REFERENCE_PATTERN = /^[\w\-.~:/?#[\]@!$&'()*+,;=%]+$/;

export function createUndefinedSecuritySchemesVisitor(reference: string) {
  const referencedSchemes = new Map<string, { defined?: boolean; from: Location[] }>();

  return {
    Root: {
      enter(root: Oas2Definition | AnyOas3Definition) {
        const schemes =
          'swagger' in root ? root.securityDefinitions : root.components?.securitySchemes;
        for (const name of Object.keys(schemes ?? {})) {
          referencedSchemes.set(name, { defined: true, from: [] });
        }
      },
    },
    SecurityScheme(_securityScheme: SecurityScheme, { key }: UserContext) {
      referencedSchemes.set(key.toString(), { defined: true, from: [] });
    },
    SecurityRequirement(requirements: SecurityRequirement, { location }: UserContext) {
      for (const requirement of Object.keys(requirements)) {
        const authScheme = referencedSchemes.get(requirement);
        const requirementLocation = location.child([requirement]);
        if (!authScheme) {
          referencedSchemes.set(requirement, { from: [requirementLocation] });
        } else {
          authScheme.from.push(requirementLocation);
        }
      }
    },
    report({ report, specVersion }: Pick<UserContext, 'report' | 'specVersion'>) {
      for (const [name, scheme] of referencedSchemes.entries()) {
        if (scheme.defined) continue;
        if (
          specVersion === 'oas3_2' &&
          !COMPONENT_NAME_PATTERN.test(name) &&
          URI_REFERENCE_PATTERN.test(name)
        ) {
          continue;
        }
        for (const reportedFromLocation of scheme.from) {
          report({
            message: `There is no \`${name}\` security scheme defined.`,
            location: reportedFromLocation.key(),
            reference,
          });
        }
      }
    },
  };
}

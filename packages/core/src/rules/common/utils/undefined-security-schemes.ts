import { COMPONENT_NAME_CHARS } from '../../../oas-types.js';
import type { Location } from '../../../ref-utils.js';
import type { Oas3SecurityRequirement } from '../../../typings/openapi.js';
import type { Oas2SecurityRequirement } from '../../../typings/swagger.js';
import type { UserContext } from '../../../walk.js';

const COMPONENT_NAME_PATTERN = new RegExp(`^[${COMPONENT_NAME_CHARS}]+$`);
// the characters that RFC 3986 allows in a URI reference
const URI_REFERENCE_PATTERN = /^[\w\-.~:/?#[\]@!$&'()*+,;=%]+$/;

export function createUndefinedSecuritySchemesVisitor(reference: string) {
  const referencedSchemes = new Map<string, { defined?: boolean; from: Location[] }>();

  return {
    NamedSecuritySchemes(securitySchemes: Record<string, unknown>) {
      for (const name of Object.keys(securitySchemes)) {
        referencedSchemes.set(name, { defined: true, from: [] });
      }
    },
    SecurityRequirement(
      requirements: Oas2SecurityRequirement | Oas3SecurityRequirement,
      { location }: UserContext
    ) {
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
        // In OpenAPI 3.2, a name that cannot be a component name but can be a URI is the URI of a Security Scheme Object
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

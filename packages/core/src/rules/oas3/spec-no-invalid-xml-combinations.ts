import type { Oas3Xml } from '../../typings/openapi.js';
import type { Oas3Rule } from '../../visitors.js';
import type { UserContext } from '../../walk.js';

const fieldsReplacedByNodeType = ['attribute', 'wrapped'] as const;

export const SpecNoInvalidXmlCombinations: Oas3Rule = () => {
  return {
    Xml(xml: Oas3Xml, { report, location, specVersion }: UserContext) {
      if (specVersion !== 'oas3_2' || xml.nodeType === undefined) return;

      for (const field of fieldsReplacedByNodeType) {
        if (xml[field] !== undefined) {
          report({
            message: `Remove the deprecated \`${field}\` field, because \`nodeType\` replaces it.`,
            location: location.child(field).key(),
            reference: 'https://redocly.com/docs/cli/rules/oas/spec-no-invalid-xml-combinations',
          });
        }
      }
    },
  };
};

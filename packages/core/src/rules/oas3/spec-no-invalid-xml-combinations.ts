import type { Oas3Xml } from '../../typings/openapi.js';
import type { Oas3Rule } from '../../visitors.js';
import type { UserContext } from '../../walk.js';

const fieldsReplacedByNodeType = ['attribute', 'wrapped'] as const;

export const SpecNoInvalidXmlCombinations: Oas3Rule = () => {
  return {
    Xml(xml: Oas3Xml, { report, location }: UserContext) {
      if (xml.nodeType === undefined) return;

      for (const field of fieldsReplacedByNodeType) {
        if (xml[field] !== undefined) {
          report({
            message: `The \`${field}\` field must not be used together with \`nodeType\`.`,
            location: location.child(field).key(),
            reference: 'https://redocly.com/docs/cli/rules/oas/spec-no-invalid-xml-combinations',
          });
        }
      }
    },
  };
};

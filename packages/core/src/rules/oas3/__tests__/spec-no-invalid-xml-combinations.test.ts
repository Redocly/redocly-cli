import { outdent } from 'outdent';

import { parseYamlToDocument, replaceSourceWithRef } from '../../../../__tests__/utils.js';
import { createConfig } from '../../../config/index.js';
import { lintDocument } from '../../../lint.js';
import { BaseResolver } from '../../../resolve.js';

describe('spec-no-invalid-xml-combinations', () => {
  it('should report the deprecated fields only when they are used together with nodeType', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.2.0
        info:
          title: Redocly Cafe
          version: 1.0.0
        paths: {}
        components:
          schemas:
            MenuItem:
              type: object
              properties:
                id:
                  type: string
                  xml:
                    attribute: true
                    nodeType: attribute
                tags:
                  type: array
                  xml:
                    wrapped: true
                    nodeType: element
                  items:
                    type: string
                category:
                  type: string
                  xml:
                    attribute: true
                name:
                  type: string
                  xml:
                    nodeType: attribute
      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({
        rules: { 'spec-no-invalid-xml-combinations': 'error' },
      }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/components/schemas/MenuItem/properties/id/xml/attribute",
              "reportOnKey": true,
              "source": "foobar.yaml",
            },
          ],
          "message": "The \`attribute\` field must not be used together with \`nodeType\`.",
          "reference": "https://redocly.com/docs/cli/rules/oas/spec-no-invalid-xml-combinations",
          "ruleId": "spec-no-invalid-xml-combinations",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/components/schemas/MenuItem/properties/tags/xml/wrapped",
              "reportOnKey": true,
              "source": "foobar.yaml",
            },
          ],
          "message": "The \`wrapped\` field must not be used together with \`nodeType\`.",
          "reference": "https://redocly.com/docs/cli/rules/oas/spec-no-invalid-xml-combinations",
          "ruleId": "spec-no-invalid-xml-combinations",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });
});

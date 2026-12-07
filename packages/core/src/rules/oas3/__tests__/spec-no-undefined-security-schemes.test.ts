import { outdent } from 'outdent';

import { parseYamlToDocument, replaceSourceWithRef } from '../../../../__tests__/utils.js';
import { createConfig } from '../../../config/index.js';
import { lintDocument } from '../../../lint.js';
import { BaseResolver } from '../../../resolve.js';

async function lint(document: ReturnType<typeof parseYamlToDocument>) {
  return lintDocument({
    externalRefResolver: new BaseResolver(),
    document,
    config: await createConfig({ rules: { 'spec-no-undefined-security-schemes': 'error' } }),
  });
}

describe('spec-no-undefined-security-schemes', () => {
  it.each(['3.0.4', '3.1.1', '3.2.0'])('reports missing schemes in OAS %s', async (version) => {
    const document = parseYamlToDocument(
      outdent`
        openapi: ${version}
        info:
          title: Test
          version: 1.0.0
        security:
          - missingRoot: []
          - alias: []
        paths:
          /pets:
            get:
              security:
                - missingOperation: []
                - {}
              callbacks:
                onEvent:
                  '{$request.body#/url}':
                    post:
                      security:
                        - missingCallback: []
                      responses:
                        '200':
                          description: OK
              responses:
                '200':
                  description: OK
          /public:
            get:
              responses:
                '200':
                  description: OK
        components:
          securitySchemes:
            apiKey:
              type: apiKey
              in: header
              name: X-API-Key
            alias:
              $ref: '#/components/securitySchemes/apiKey'
        `,
      'foobar.yaml'
    );

    const results = await lint(document);

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/security/0/missingRoot",
              "reportOnKey": true,
              "source": "foobar.yaml",
            },
          ],
          "message": "There is no \`missingRoot\` security scheme defined.",
          "reference": "https://redocly.com/docs/cli/rules/oas/spec-no-undefined-security-schemes",
          "ruleId": "spec-no-undefined-security-schemes",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/paths/~1pets/get/security/0/missingOperation",
              "reportOnKey": true,
              "source": "foobar.yaml",
            },
          ],
          "message": "There is no \`missingOperation\` security scheme defined.",
          "reference": "https://redocly.com/docs/cli/rules/oas/spec-no-undefined-security-schemes",
          "ruleId": "spec-no-undefined-security-schemes",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/paths/~1pets/get/callbacks/onEvent/{$request.body#~1url}/post/security/0/missingCallback",
              "reportOnKey": true,
              "source": "foobar.yaml",
            },
          ],
          "message": "There is no \`missingCallback\` security scheme defined.",
          "reference": "https://redocly.com/docs/cli/rules/oas/spec-no-undefined-security-schemes",
          "ruleId": "spec-no-undefined-security-schemes",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('reports an undefined scheme in a webhook', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.1.1
        info:
          title: Test
          version: 1.0.0
        paths: {}
        webhooks:
          event:
            post:
              security:
                - missingWebhook: []
              responses:
                '200':
                  description: OK
        `,
      'foobar.yaml'
    );

    const results = await lint(document);

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/webhooks/event/post/security/0/missingWebhook",
              "reportOnKey": true,
              "source": "foobar.yaml",
            },
          ],
          "message": "There is no \`missingWebhook\` security scheme defined.",
          "reference": "https://redocly.com/docs/cli/rules/oas/spec-no-undefined-security-schemes",
          "ruleId": "spec-no-undefined-security-schemes",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('skips URI-like scheme names in OAS 3.2', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.2.0
        info:
          title: Test
          version: 1.0.0
        security:
          - https://example.com/security.yaml#/components/securitySchemes/bearer: []
          - missingScheme: []
        paths: {}
        `,
      'foobar.yaml'
    );

    const results = await lint(document);

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/security/1/missingScheme",
              "reportOnKey": true,
              "source": "foobar.yaml",
            },
          ],
          "message": "There is no \`missingScheme\` security scheme defined.",
          "reference": "https://redocly.com/docs/cli/rules/oas/spec-no-undefined-security-schemes",
          "ruleId": "spec-no-undefined-security-schemes",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });
});

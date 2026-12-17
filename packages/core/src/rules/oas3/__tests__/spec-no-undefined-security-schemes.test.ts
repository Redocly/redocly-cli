import { outdent } from 'outdent';

import { parseYamlToDocument, replaceSourceWithRef } from '../../../../__tests__/utils.js';
import { createConfig } from '../../../config/index.js';
import { lintDocument } from '../../../lint.js';
import { BaseResolver } from '../../../resolve.js';

describe('spec-no-undefined-security-schemes', () => {
  it('should report security requirements without a declared security scheme', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.2.0
        info:
          title: Redocly Cafe
          version: 1.0.0
        security:
          - OAuth2: []
        paths:
          /orders:
            get:
              operationId: listOrders
              security:
                - bearerAuth: []
              responses:
                '200':
                  description: OK
        components:
          securitySchemes:
            ApiKey:
              type: apiKey
              name: X-API-Key
              in: header
      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'spec-no-undefined-security-schemes': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/security/0/OAuth2",
              "reportOnKey": true,
              "source": "foobar.yaml",
            },
          ],
          "message": "There is no \`OAuth2\` security scheme defined.",
          "reference": "https://redocly.com/docs/cli/rules/oas/spec-no-undefined-security-schemes",
          "ruleId": "spec-no-undefined-security-schemes",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/paths/~1orders/get/security/0/bearerAuth",
              "reportOnKey": true,
              "source": "foobar.yaml",
            },
          ],
          "message": "There is no \`bearerAuth\` security scheme defined.",
          "reference": "https://redocly.com/docs/cli/rules/oas/spec-no-undefined-security-schemes",
          "ruleId": "spec-no-undefined-security-schemes",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should not report declared security schemes or operations without security', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.2.0
        info:
          title: Redocly Cafe
          version: 1.0.0
        paths:
          /menu:
            get:
              operationId: listMenuItems
              responses:
                '200':
                  description: OK
          /orders:
            get:
              operationId: listOrders
              security:
                - ApiKey: []
                - InternalKey: []
                - {}
              responses:
                '200':
                  description: OK
        components:
          securitySchemes:
            ApiKey:
              type: apiKey
              name: X-API-Key
              in: header
            InternalKey:
              $ref: '#/components/securitySchemes/ApiKey'
      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'spec-no-undefined-security-schemes': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });
});

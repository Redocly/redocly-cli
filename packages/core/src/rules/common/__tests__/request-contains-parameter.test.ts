import { outdent } from 'outdent';

import { parseYamlToDocument, replaceSourceWithRef } from '../../../../__tests__/utils.js';
import { createConfig } from '../../../config/index.js';
import { lintDocument } from '../../../lint.js';
import { BaseResolver } from '../../../resolve.js';

describe('request-contains-parameter', () => {
  it('should report the operations that do not contain the required parameters', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.2.0
        info:
          title: Redocly Cafe
          version: 1.0.0
        paths:
          /menu:
            parameters:
              - $ref: '#/components/parameters/RequestId'
            get:
              summary: List menu items
            post:
              summary: Create a menu item
            additionalOperations:
              LINK:
                summary: Link a menu item
          /orders:
            post:
              summary: Create an order
              parameters:
                - $ref: '#/components/parameters/RequestId'
                - name: X-User-Id
                  in: query
                  schema:
                    type: string
            get:
              summary: List orders
          /health:
            get:
              summary: Check the health
              callbacks:
                onRecovery:
                  '{$request.query.callbackUrl}':
                    post:
                      summary: Report the recovery
              parameters:
                - $ref: '#/components/parameters/RequestId'
        components:
          parameters:
            RequestId:
              name: x-request-id
              in: header
              schema:
                type: string
      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({
        rules: {
          'request-contains-parameter': {
            severity: 'error',
            parameters: [
              { name: 'X-Request-Id', in: 'header' },
              {
                name: 'X-User-Id',
                in: 'header',
                methods: ['GET', 'link'],
                excludedPaths: ['/health'],
              },
            ],
          },
        },
      }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/paths/~1menu/get/parameters",
              "reportOnKey": true,
              "source": "foobar.yaml",
            },
          ],
          "message": "Operation must contain the "X-User-Id" header parameter.",
          "reference": "https://redocly.com/docs/cli/rules/oas/request-contains-parameter",
          "ruleId": "request-contains-parameter",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/paths/~1menu/additionalOperations/LINK/parameters",
              "reportOnKey": true,
              "source": "foobar.yaml",
            },
          ],
          "message": "Operation must contain the "X-User-Id" header parameter.",
          "reference": "https://redocly.com/docs/cli/rules/oas/request-contains-parameter",
          "ruleId": "request-contains-parameter",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/paths/~1orders/get/parameters",
              "reportOnKey": true,
              "source": "foobar.yaml",
            },
          ],
          "message": "Operation must contain the "X-Request-Id" header parameter.",
          "reference": "https://redocly.com/docs/cli/rules/oas/request-contains-parameter",
          "ruleId": "request-contains-parameter",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/paths/~1orders/get/parameters",
              "reportOnKey": true,
              "source": "foobar.yaml",
            },
          ],
          "message": "Operation must contain the "X-User-Id" header parameter.",
          "reference": "https://redocly.com/docs/cli/rules/oas/request-contains-parameter",
          "ruleId": "request-contains-parameter",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/paths/~1health/get/callbacks/onRecovery/{$request.query.callbackUrl}/post/parameters",
              "reportOnKey": true,
              "source": "foobar.yaml",
            },
          ],
          "message": "Operation must contain the "X-Request-Id" header parameter.",
          "reference": "https://redocly.com/docs/cli/rules/oas/request-contains-parameter",
          "ruleId": "request-contains-parameter",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });
});

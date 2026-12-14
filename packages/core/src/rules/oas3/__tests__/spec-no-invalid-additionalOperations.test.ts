import { outdent } from 'outdent';

import { parseYamlToDocument, replaceSourceWithRef } from '../../../../__tests__/utils.js';
import { createConfig } from '../../../config/index.js';
import { lintDocument } from '../../../lint.js';
import { BaseResolver } from '../../../resolve.js';

describe('spec-no-invalid-additionalOperations', () => {
  it('should report only the methods that have their own field in a path item', async () => {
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
                  description: Successful operation.
            additionalOperations:
              GET:
                operationId: listMenuItemsAgain
                responses:
                  '200':
                    description: Successful operation.
              QUERY:
                operationId: queryMenuItems
                responses:
                  '200':
                    description: Successful operation.
              LINK:
                operationId: linkMenuItems
                responses:
                  '204':
                    description: Successful operation.
              get:
                operationId: listMenuItemsLowercase
                responses:
                  '200':
                    description: Successful operation.
          /orders:
            $ref: '#/components/pathItems/Orders'
            additionalOperations:
              POST:
                operationId: createOrder
                responses:
                  '201':
                    description: Order created.
        components:
          pathItems:
            Orders:
              get:
                operationId: listOrders
                responses:
                  '200':
                    description: Successful operation.
      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({
        rules: { 'spec-no-invalid-additionalOperations': 'error' },
      }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/paths/~1menu/additionalOperations/GET",
              "reportOnKey": true,
              "source": "foobar.yaml",
            },
          ],
          "message": "The \`GET\` operation must be defined in the \`get\` field, not in \`additionalOperations\`.",
          "reference": "https://redocly.com/docs/cli/rules/oas/spec-no-invalid-additionalOperations",
          "ruleId": "spec-no-invalid-additionalOperations",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/paths/~1menu/additionalOperations/QUERY",
              "reportOnKey": true,
              "source": "foobar.yaml",
            },
          ],
          "message": "The \`QUERY\` operation must be defined in the \`query\` field, not in \`additionalOperations\`.",
          "reference": "https://redocly.com/docs/cli/rules/oas/spec-no-invalid-additionalOperations",
          "ruleId": "spec-no-invalid-additionalOperations",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/paths/~1orders/additionalOperations/POST",
              "reportOnKey": true,
              "source": "foobar.yaml",
            },
          ],
          "message": "The \`POST\` operation must be defined in the \`post\` field, not in \`additionalOperations\`.",
          "reference": "https://redocly.com/docs/cli/rules/oas/spec-no-invalid-additionalOperations",
          "ruleId": "spec-no-invalid-additionalOperations",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });
});

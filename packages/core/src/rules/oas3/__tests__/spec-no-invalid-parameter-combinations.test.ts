import { outdent } from 'outdent';

import { parseYamlToDocument, replaceSourceWithRef } from '../../../../__tests__/utils.js';
import { createConfig } from '../../../config/index.js';
import { lintDocument } from '../../../lint.js';
import { BaseResolver } from '../../../resolve.js';

describe('spec-no-invalid-parameter-combinations', () => {
  it('should report invalid combinations of parameter and header fields', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.2.0
        info:
          title: Redocly Cafe
          version: 1.0.0
        paths:
          /orders/{orderId}:
            parameters:
              - name: orderId
                in: path
                schema:
                  type: string
            get:
              operationId: getOrder
              parameters:
                - name: status
                  in: query
                  schema:
                    type: string
                  content:
                    application/json:
                      schema:
                        type: string
                - name: limit
                  in: query
                  schema:
                    type: integer
                  example: 10
                  examples:
                    small:
                      value: 10
              responses:
                '200':
                  description: OK
                  headers:
                    X-Rate-Limit-Remaining:
                      schema:
                        type: integer
                      example: 10
                      examples:
                        small:
                          value: 10
        components:
          parameters:
            ItemId:
              name: '{itemId}'
              in: path
              required: false
              schema:
                type: string
      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({
        rules: { 'spec-no-invalid-parameter-combinations': 'error' },
      }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/paths/~1orders~1{orderId}/parameters/0",
              "reportOnKey": false,
              "source": "foobar.yaml",
            },
          ],
          "message": "A path parameter must have \`required: true\`.",
          "reference": "https://redocly.com/docs/cli/rules/oas/spec-no-invalid-parameter-combinations",
          "ruleId": "spec-no-invalid-parameter-combinations",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/paths/~1orders~1{orderId}/get/parameters/0/schema",
              "reportOnKey": true,
              "source": "foobar.yaml",
            },
          ],
          "message": "The \`schema\` and \`content\` fields of a Parameter Object are mutually exclusive.",
          "reference": "https://redocly.com/docs/cli/rules/oas/spec-no-invalid-parameter-combinations",
          "ruleId": "spec-no-invalid-parameter-combinations",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/paths/~1orders~1{orderId}/get/parameters/1/example",
              "reportOnKey": true,
              "source": "foobar.yaml",
            },
          ],
          "message": "The \`example\` and \`examples\` fields of a Parameter Object are mutually exclusive.",
          "reference": "https://redocly.com/docs/cli/rules/oas/spec-no-invalid-parameter-combinations",
          "ruleId": "spec-no-invalid-parameter-combinations",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/paths/~1orders~1{orderId}/get/responses/200/headers/X-Rate-Limit-Remaining/example",
              "reportOnKey": true,
              "source": "foobar.yaml",
            },
          ],
          "message": "The \`example\` and \`examples\` fields of a Header Object are mutually exclusive.",
          "reference": "https://redocly.com/docs/cli/rules/oas/spec-no-invalid-parameter-combinations",
          "ruleId": "spec-no-invalid-parameter-combinations",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/components/parameters/ItemId/required",
              "reportOnKey": false,
              "source": "foobar.yaml",
            },
          ],
          "message": "A path parameter must have \`required: true\`.",
          "reference": "https://redocly.com/docs/cli/rules/oas/spec-no-invalid-parameter-combinations",
          "ruleId": "spec-no-invalid-parameter-combinations",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/components/parameters/ItemId/name",
              "reportOnKey": false,
              "source": "foobar.yaml",
            },
          ],
          "message": "The \`name\` of a path parameter must not contain \`{\` or \`}\`.",
          "reference": "https://redocly.com/docs/cli/rules/oas/spec-no-invalid-parameter-combinations",
          "ruleId": "spec-no-invalid-parameter-combinations",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should not report valid parameters and headers', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.2.0
        info:
          title: Redocly Cafe
          version: 1.0.0
        paths:
          /orders/{orderId}:
            parameters:
              - name: orderId
                in: path
                required: true
                schema:
                  type: string
            get:
              operationId: getOrder
              parameters:
                - name: status
                  in: query
                  content:
                    application/json:
                      schema:
                        type: string
                - name: limit
                  in: query
                  schema:
                    type: integer
                  examples:
                    small:
                      value: 10
              responses:
                '200':
                  description: OK
                  headers:
                    X-Rate-Limit-Remaining:
                      schema:
                        type: integer
                      example: 10
      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({
        rules: { 'spec-no-invalid-parameter-combinations': 'error' },
      }),
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });
});

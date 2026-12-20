import { outdent } from 'outdent';

import { parseYamlToDocument, replaceSourceWithRef } from '../../../../__tests__/utils.js';
import { createConfig } from '../../../config/index.js';
import { lintDocument } from '../../../lint.js';
import { BaseResolver } from '../../../resolve.js';

describe('spec-no-invalid-parameter-combinations', () => {
  it('should report header names that are not HTTP tokens', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.2.0
        info:
          title: Redocly Cafe
          version: 1.0.0
        paths:
          /orders:
            get:
              operationId: listOrders
              parameters:
                - name: X-Request-ID
                  in: header
                  schema:
                    type: string
                - name: Bad[Header]
                  in: header
                  schema:
                    type: string
              responses:
                '200':
                  description: OK
                  headers:
                    Rate Limit:
                      schema:
                        type: integer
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
              "pointer": "#/paths/~1orders/get/parameters/1/name",
              "reportOnKey": false,
              "source": "foobar.yaml",
            },
          ],
          "message": "\`Bad[Header]\` is not a valid HTTP header name (RFC 9110 field-name token).",
          "reference": "https://redocly.com/docs/cli/rules/oas/spec-no-invalid-parameter-combinations",
          "ruleId": "spec-no-invalid-parameter-combinations",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/paths/~1orders/get/responses/200/headers/Rate Limit",
              "reportOnKey": true,
              "source": "foobar.yaml",
            },
          ],
          "message": "\`Rate Limit\` is not a valid HTTP header name (RFC 9110 field-name token).",
          "reference": "https://redocly.com/docs/cli/rules/oas/spec-no-invalid-parameter-combinations",
          "ruleId": "spec-no-invalid-parameter-combinations",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should report allowReserved outside `in: query` in OAS 3.1', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.1.1
        info:
          title: Redocly Cafe
          version: 1.0.0
        paths:
          /orders:
            get:
              operationId: listOrders
              parameters:
                - name: status
                  in: query
                  allowReserved: true
                  schema:
                    type: string
                - name: X-Request-ID
                  in: header
                  allowReserved: false
                  schema:
                    type: string
                - name: filter
                  in: query
                  allowReserved: true
                  content:
                    application/json:
                      schema:
                        type: object
              responses:
                '200':
                  description: OK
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
              "pointer": "#/paths/~1orders/get/parameters/1/allowReserved",
              "reportOnKey": true,
              "source": "foobar.yaml",
            },
          ],
          "message": "\`allowReserved\` applies only to parameters with \`in: query\`.",
          "reference": "https://redocly.com/docs/cli/rules/oas/spec-no-invalid-parameter-combinations",
          "ruleId": "spec-no-invalid-parameter-combinations",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/paths/~1orders/get/parameters/2/allowReserved",
              "reportOnKey": true,
              "source": "foobar.yaml",
            },
          ],
          "message": "\`allowReserved\` can only be used with \`schema\`, not \`content\`.",
          "reference": "https://redocly.com/docs/cli/rules/oas/spec-no-invalid-parameter-combinations",
          "ruleId": "spec-no-invalid-parameter-combinations",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should report allowReserved where values are not percent-encoded in OAS 3.2', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.2.0
        info:
          title: Redocly Cafe
          version: 1.0.0
        paths:
          /orders/{orderId}:
            get:
              operationId: getOrder
              parameters:
                - name: orderId
                  in: path
                  required: true
                  allowReserved: true
                  schema:
                    type: string
                - name: session
                  in: cookie
                  allowReserved: true
                  schema:
                    type: string
                - name: X-Request-ID
                  in: header
                  allowReserved: true
                  schema:
                    type: string
                - name: preferences
                  in: cookie
                  style: cookie
                  allowReserved: true
                  schema:
                    type: string
              responses:
                '200':
                  description: OK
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
              "pointer": "#/paths/~1orders~1{orderId}/get/parameters/2/allowReserved",
              "reportOnKey": true,
              "source": "foobar.yaml",
            },
          ],
          "message": "\`allowReserved\` applies only to parameters whose \`in\` and \`style\` percent-encode the value, not to headers or to cookies with \`style: cookie\`.",
          "reference": "https://redocly.com/docs/cli/rules/oas/spec-no-invalid-parameter-combinations",
          "ruleId": "spec-no-invalid-parameter-combinations",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/paths/~1orders~1{orderId}/get/parameters/3/allowReserved",
              "reportOnKey": true,
              "source": "foobar.yaml",
            },
          ],
          "message": "\`allowReserved\` applies only to parameters whose \`in\` and \`style\` percent-encode the value, not to headers or to cookies with \`style: cookie\`.",
          "reference": "https://redocly.com/docs/cli/rules/oas/spec-no-invalid-parameter-combinations",
          "ruleId": "spec-no-invalid-parameter-combinations",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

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

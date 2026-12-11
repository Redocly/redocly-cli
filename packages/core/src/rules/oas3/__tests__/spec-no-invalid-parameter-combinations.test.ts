import { outdent } from 'outdent';

import { parseYamlToDocument, replaceSourceWithRef } from '../../../../__tests__/utils.js';
import { createConfig } from '../../../config/index.js';
import { lintDocument } from '../../../lint.js';
import { BaseResolver } from '../../../resolve.js';

async function lintWithRule(source: string) {
  const document = parseYamlToDocument(source, 'foobar.yaml');
  return lintDocument({
    externalRefResolver: new BaseResolver(),
    document,
    config: await createConfig({
      rules: { 'spec-no-invalid-parameter-combinations': 'error' },
    }),
  });
}

describe('spec-no-invalid-parameter-combinations', () => {
  it.each(['3.0.4', '3.1.1', '3.2.0'])(
    'reports invalid HTTP header names in OAS %s',
    async (version) => {
      const results = await lintWithRule(
        outdent`
          openapi: ${version}
          info:
            title: Header names
            version: 1.0.0
          paths:
            /items:
              get:
                parameters:
                  - name: Bad[Header]
                    in: header
                    schema: { type: string }
                  - name: "Bad Header"
                    in: header
                    schema: { type: string }
                  - name: 'X:Foo'
                    in: header
                    schema: { type: string }
                  - name: ""
                    in: header
                    schema: { type: string }
                  - name: X-Request-ID
                    in: header
                    schema: { type: string }
                  - name: "x-~!#$%&'*+.^_\`|"
                    in: header
                    schema: { type: string }
                  - name: Bad[Header]
                    in: query
                    schema: { type: string }
                  - name: Bad[Header]
                    in: cookie
                    schema: { type: string }
                requestBody:
                  content:
                    application/x-www-form-urlencoded:
                      schema:
                        type: object
                        properties:
                          token: { type: string }
                      encoding:
                        token:
                          headers:
                            Bad Header:
                              schema: { type: string }
                responses:
                  '200':
                    description: OK
                    headers:
                      Bad[Header]:
                        schema: { type: string }
                      X-Request-ID:
                        schema: { type: string }
                  '201':
                    description: Created
                    headers:
                      Bad[Header]:
                        $ref: '#/components/headers/Ok-Header'
                  '202':
                    description: Accepted
                    headers:
                      Bad[Again]:
                        $ref: '#/components/headers/Ok-Header'
          components:
            headers:
              Ok-Header:
                schema: { type: string }
        `
      );

      expect(results.map((result) => [result.location[0].pointer, result.message])).toEqual([
        [
          '#/paths/~1items/get/parameters/0/name',
          '`Bad[Header]` is not a valid HTTP header name (RFC 9110 field-name token).',
        ],
        [
          '#/paths/~1items/get/parameters/1/name',
          '`Bad Header` is not a valid HTTP header name (RFC 9110 field-name token).',
        ],
        [
          '#/paths/~1items/get/parameters/2/name',
          '`X:Foo` is not a valid HTTP header name (RFC 9110 field-name token).',
        ],
        [
          '#/paths/~1items/get/parameters/3/name',
          '`` is not a valid HTTP header name (RFC 9110 field-name token).',
        ],
        [
          '#/paths/~1items/get/requestBody/content/application~1x-www-form-urlencoded/encoding/token/headers/Bad Header',
          '`Bad Header` is not a valid HTTP header name (RFC 9110 field-name token).',
        ],
        [
          '#/paths/~1items/get/responses/200/headers/Bad[Header]',
          '`Bad[Header]` is not a valid HTTP header name (RFC 9110 field-name token).',
        ],
        [
          '#/paths/~1items/get/responses/201/headers/Bad[Header]',
          '`Bad[Header]` is not a valid HTTP header name (RFC 9110 field-name token).',
        ],
        [
          '#/paths/~1items/get/responses/202/headers/Bad[Again]',
          '`Bad[Again]` is not a valid HTTP header name (RFC 9110 field-name token).',
        ],
      ]);
    }
  );

  it.each(['3.0.4', '3.1.1'])(
    'checks allowReserved in OAS %s according to the query-only rule',
    async (version) => {
      const results = await lintWithRule(
        outdent`
          openapi: ${version}
          info:
            title: allowReserved
            version: 1.0.0
          paths:
            /items/{id}:
              get:
                parameters:
                  - name: header
                    in: header
                    allowReserved: true
                    schema: { type: string }
                  - name: falseHeader
                    in: header
                    allowReserved: false
                    schema: { type: string }
                  - name: id
                    in: path
                    required: true
                    allowReserved: true
                    schema: { type: string }
                  - name: session
                    in: cookie
                    allowReserved: true
                    schema: { type: string }
                  - name: search
                    in: query
                    allowReserved: true
                    schema: { type: string }
                  - name: encoded
                    in: query
                    allowReserved: true
                    content:
                      text/plain:
                        schema: { type: string }
        `
      );

      expect(results.map((result) => [result.location[0].pointer, result.message])).toEqual([
        [
          '#/paths/~1items~1{id}/get/parameters/0/allowReserved',
          '`allowReserved` only applies to parameters with `in: query`.',
        ],
        [
          '#/paths/~1items~1{id}/get/parameters/1/allowReserved',
          '`allowReserved` only applies to parameters with `in: query`.',
        ],
        [
          '#/paths/~1items~1{id}/get/parameters/2/allowReserved',
          '`allowReserved` only applies to parameters with `in: query`.',
        ],
        [
          '#/paths/~1items~1{id}/get/parameters/3/allowReserved',
          '`allowReserved` only applies to parameters with `in: query`.',
        ],
        [
          '#/paths/~1items~1{id}/get/parameters/5/allowReserved',
          '`allowReserved` can only be used with `schema`, not `content`.',
        ],
      ]);
    }
  );

  it('checks allowReserved in OAS 3.2 according to percent-encoding behavior', async () => {
    const results = await lintWithRule(
      outdent`
        openapi: 3.2.0
        info:
          title: allowReserved
          version: 1.0.0
        paths:
          /items/{id}:
            get:
              parameters:
                - name: header
                  in: header
                  allowReserved: true
                  schema: { type: string }
                - name: id
                  in: path
                  required: true
                  allowReserved: true
                  schema: { type: string }
                - name: cookie
                  in: cookie
                  style: cookie
                  allowReserved: true
                  schema: { type: string }
                - name: formCookie
                  in: cookie
                  style: form
                  allowReserved: true
                  schema: { type: string }
                - name: defaultCookie
                  in: cookie
                  allowReserved: true
                  schema: { type: string }
                - name: search
                  in: query
                  allowReserved: true
                  schema: { type: string }
                - name: encoded
                  in: query
                  allowReserved: true
                  content:
                    text/plain:
                      schema: { type: string }
      `
    );

    expect(results.map((result) => [result.location[0].pointer, result.message])).toEqual([
      [
        '#/paths/~1items~1{id}/get/parameters/0/allowReserved',
        '`allowReserved` only applies to `in`/`style` values that percent-encode (not `in: header` or `in: cookie` with `style: cookie`).',
      ],
      [
        '#/paths/~1items~1{id}/get/parameters/2/allowReserved',
        '`allowReserved` only applies to `in`/`style` values that percent-encode (not `in: header` or `in: cookie` with `style: cookie`).',
      ],
      [
        '#/paths/~1items~1{id}/get/parameters/6/allowReserved',
        '`allowReserved` can only be used with `schema`, not `content`.',
      ],
    ]);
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

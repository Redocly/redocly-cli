import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { outdent } from 'outdent';

import { parseYamlToDocument, replaceSourceWithRef } from '../../../../__tests__/utils.js';
import { createConfig } from '../../../config/index.js';
import { lintDocument } from '../../../lint.js';
import { BaseResolver } from '../../../resolve.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

vi.setConfig({ testTimeout: 10000 });

describe('no-invalid-media-type-examples', () => {
  it('should report every invalid example that references the same schema', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.0.0
        paths:
          /pet:
            get:
              responses:
                200:
                  content:
                    application/json:
                      example:
                        a: 13
                      schema:
                        $ref: '#/components/schemas/Pet'
          /pets:
            get:
              responses:
                200:
                  content:
                    application/json:
                      example:
                        a: 42
                      schema:
                        $ref: '#/components/schemas/Pet'
        components:
          schemas:
            Pet:
              type: object
              properties:
                a:
                  type: string
      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'no-invalid-media-type-examples': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "from": {
            "pointer": "#/paths/~1pet/get/responses/200/content/application~1json",
            "source": "foobar.yaml",
          },
          "location": [
            {
              "pointer": "#/paths/~1pet/get/responses/200/content/application~1json/example/a",
              "reportOnKey": false,
              "source": "foobar.yaml",
            },
          ],
          "message": "Example value must conform to the schema: \`a\` property type must be string.",
          "reference": "https://redocly.com/docs/cli/rules/oas/no-invalid-media-type-examples",
          "ruleId": "no-invalid-media-type-examples",
          "severity": "error",
          "suggest": [],
        },
        {
          "from": {
            "pointer": "#/paths/~1pets/get/responses/200/content/application~1json",
            "source": "foobar.yaml",
          },
          "location": [
            {
              "pointer": "#/paths/~1pets/get/responses/200/content/application~1json/example/a",
              "reportOnKey": false,
              "source": "foobar.yaml",
            },
          ],
          "message": "Example value must conform to the schema: \`a\` property type must be string.",
          "reference": "https://redocly.com/docs/cli/rules/oas/no-invalid-media-type-examples",
          "ruleId": "no-invalid-media-type-examples",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should report on invalid example', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.0.0
        paths:
          /pet:
            get:
              responses:
                200:
                  content:
                    application/json:
                      example:
                        a: 13
                        b: "string"
                      schema:
                        type: object
                        properties:
                          a:
                            type: string
                          b:
                            type: number

      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'no-invalid-media-type-examples': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "from": {
            "pointer": "#/paths/~1pet/get/responses/200/content/application~1json",
            "source": "foobar.yaml",
          },
          "location": [
            {
              "pointer": "#/paths/~1pet/get/responses/200/content/application~1json/example/a",
              "reportOnKey": false,
              "source": "foobar.yaml",
            },
          ],
          "message": "Example value must conform to the schema: \`a\` property type must be string.",
          "reference": "https://redocly.com/docs/cli/rules/oas/no-invalid-media-type-examples",
          "ruleId": "no-invalid-media-type-examples",
          "severity": "error",
          "suggest": [],
        },
        {
          "from": {
            "pointer": "#/paths/~1pet/get/responses/200/content/application~1json",
            "source": "foobar.yaml",
          },
          "location": [
            {
              "pointer": "#/paths/~1pet/get/responses/200/content/application~1json/example/b",
              "reportOnKey": false,
              "source": "foobar.yaml",
            },
          ],
          "message": "Example value must conform to the schema: \`b\` property type must be number.",
          "reference": "https://redocly.com/docs/cli/rules/oas/no-invalid-media-type-examples",
          "ruleId": "no-invalid-media-type-examples",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should report readOnly property in requestBody example', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.0.0
        paths:
          /pet:
            post:
              requestBody:
                content:
                  application/json:
                    examples:
                      invalid:
                        value:
                          readOnlyProp: "propValue"
                      valid:
                        value:
                          writeOnlyProp: "propValue"
                    schema:
                      type: object
                      properties:
                        readOnlyProp:
                          type: string
                          readOnly: true
                        writeOnlyProp:
                          type: string
                          writeOnly: true
      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'no-invalid-media-type-examples': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "from": {
            "pointer": "#/paths/~1pet/post/requestBody/content/application~1json",
            "source": "foobar.yaml",
          },
          "location": [
            {
              "pointer": "#/paths/~1pet/post/requestBody/content/application~1json/examples/invalid/value/readOnlyProp",
              "reportOnKey": false,
              "source": "foobar.yaml",
            },
          ],
          "message": "Example value must conform to the schema: \`readOnlyProp\` property must NOT be present in request context.",
          "reference": "https://redocly.com/docs/cli/rules/oas/no-invalid-media-type-examples",
          "ruleId": "no-invalid-media-type-examples",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should report readOnly property in parameter content example', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.0.0
        paths:
          /pet:
            get:
              parameters:
                - name: filter
                  in: query
                  content:
                    application/json:
                      examples:
                        invalid:
                          value:
                            readOnlyProp: "propValue"
                        valid:
                          value:
                            writeOnlyProp: "propValue"
                      schema:
                        type: object
                        properties:
                          readOnlyProp:
                            type: string
                            readOnly: true
                          writeOnlyProp:
                            type: string
                            writeOnly: true
              responses:
                '204':
                  description: No content
      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'no-invalid-media-type-examples': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "from": {
            "pointer": "#/paths/~1pet/get/parameters/0/content/application~1json",
            "source": "foobar.yaml",
          },
          "location": [
            {
              "pointer": "#/paths/~1pet/get/parameters/0/content/application~1json/examples/invalid/value/readOnlyProp",
              "reportOnKey": false,
              "source": "foobar.yaml",
            },
          ],
          "message": "Example value must conform to the schema: \`readOnlyProp\` property must NOT be present in request context.",
          "reference": "https://redocly.com/docs/cli/rules/oas/no-invalid-media-type-examples",
          "ruleId": "no-invalid-media-type-examples",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should report writeOnly property in response examples', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.0.0
        paths:
          /pet:
            get:
              responses:
                '200':
                  content:
                    application/json:
                      schema:
                        type: object
                        properties:
                          readOnlyProp:
                            type: string
                            readOnly: true
                          writeOnlyProp:
                            type: string
                            writeOnly: true
                      examples:
                        valid:
                          value:
                            readOnlyProp: "propValue"
                        invalid:
                          value:
                            writeOnlyProp: "should be forbidden in response"
      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'no-invalid-media-type-examples': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "from": {
            "pointer": "#/paths/~1pet/get/responses/200/content/application~1json",
            "source": "foobar.yaml",
          },
          "location": [
            {
              "pointer": "#/paths/~1pet/get/responses/200/content/application~1json/examples/invalid/value/writeOnlyProp",
              "reportOnKey": false,
              "source": "foobar.yaml",
            },
          ],
          "message": "Example value must conform to the schema: \`writeOnlyProp\` property must NOT be present in response context.",
          "reference": "https://redocly.com/docs/cli/rules/oas/no-invalid-media-type-examples",
          "ruleId": "no-invalid-media-type-examples",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should report on invalid example with allowAdditionalProperties', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.0.0
        paths:
          /pet:
            get:
              responses:
                200:
                  content:
                    application/json:
                      example:
                        a: "string"
                        b: 13
                        c: unknown
                      schema:
                        type: object
                        properties:
                          a:
                            type: string
                          b:
                            type: number

      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({
        rules: {
          'no-invalid-media-type-examples': {
            severity: 'error',
            allowAdditionalProperties: false,
          },
        },
      }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "from": {
            "pointer": "#/paths/~1pet/get/responses/200/content/application~1json",
            "source": "foobar.yaml",
          },
          "location": [
            {
              "pointer": "#/paths/~1pet/get/responses/200/content/application~1json/example/c",
              "reportOnKey": true,
              "source": "foobar.yaml",
            },
          ],
          "message": "Example value must conform to the schema: must NOT have unevaluated properties \`c\`.",
          "reference": "https://redocly.com/docs/cli/rules/oas/no-invalid-media-type-examples",
          "ruleId": "no-invalid-media-type-examples",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should report on invalid example with a falsy value', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.1.0
        paths:
          /test:
            get:
              responses:
                '200':
                  content:
                    application/json:
                      schema:
                        type: string
                      example: false
      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({
        rules: {
          'no-invalid-media-type-examples': {
            severity: 'error',
            allowAdditionalProperties: false,
          },
        },
      }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "from": {
            "pointer": "#/paths/~1test/get/responses/200/content/application~1json",
            "source": "foobar.yaml",
          },
          "location": [
            {
              "pointer": "#/paths/~1test/get/responses/200/content/application~1json/example",
              "reportOnKey": false,
              "source": "foobar.yaml",
            },
          ],
          "message": "Example value must conform to the schema: type must be string.",
          "reference": "https://redocly.com/docs/cli/rules/oas/no-invalid-media-type-examples",
          "ruleId": "no-invalid-media-type-examples",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should not report on valid example with allowAdditionalProperties', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.0.0
        paths:
          /pet:
            get:
              responses:
                200:
                  content:
                    application/json:
                      example:
                        a: "string"
                        b: 13
                      schema:
                        type: object
                        properties:
                          a:
                            type: string
                          b:
                            type: number

      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({
        rules: {
          'no-invalid-media-type-examples': {
            severity: 'error',
            allowAdditionalProperties: false,
          },
        },
      }),
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });

  it('should not report on valid example with allowAdditionalProperties and allOf and $ref', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.0.0
        components:
          schemas:
            C:
              properties:
                c:
                  type: string
        paths:
          /pet:
            get:
              responses:
                200:
                  content:
                    application/json:
                      example:
                        a: "string"
                        b: 13
                        c: "string"
                      schema:
                        type: object
                        allOf:
                          - $ref: '#/components/schemas/C'
                        properties:
                          a:
                            type: string
                          b:
                            type: number

      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({
        rules: {
          'no-invalid-media-type-examples': {
            severity: 'error',
            allowAdditionalProperties: false,
          },
        },
      }),
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });

  it('should not on invalid examples', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.0.0
        components:
          examples:
            test:
              value:
                a: 23
                b: 25
        paths:
          /pet:
            get:
              responses:
                200:
                  content:
                    application/json:
                      examples:
                        test:
                          $ref: '#/components/examples/test'
                        test2:
                          value:
                            a: test
                            b: 35
                      schema:
                        type: object
                        properties:
                          a:
                            type: string
                          b:
                            type: number

      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({
        rules: {
          'no-invalid-media-type-examples': {
            severity: 'error',
            allowAdditionalProperties: false,
          },
        },
      }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "from": {
            "pointer": "#/paths/~1pet/get/responses/200/content/application~1json",
            "source": "foobar.yaml",
          },
          "location": [
            {
              "pointer": "#/components/examples/test/value/a",
              "reportOnKey": false,
              "source": "foobar.yaml",
            },
          ],
          "message": "Example value must conform to the schema: \`a\` property type must be string.",
          "reference": "https://redocly.com/docs/cli/rules/oas/no-invalid-media-type-examples",
          "ruleId": "no-invalid-media-type-examples",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should not report if no examples', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.0.0
        paths:
          /pet:
            get:
              responses:
                200:
                  content:
                    application/json:
                      example:
                        a: test
                        b: 35

      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'no-invalid-media-type-examples': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });

  it('should not report if no schema', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.0.0
        paths:
          /pet:
            get:
              responses:
                200:
                  content:
                    application/json:
                      schema:
                        type: object
                        properties:
                          a:
                            type: string
                          b:
                            type: number

      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'no-invalid-media-type-examples': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });

  it('should work with cross-file $ref', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.0.0
        components:
          schemas:
            C:
              $ref: './fixtures/common.yaml#/components/schemas/A'
        paths:
          /pet:
            get:
              responses:
                200:
                  content:
                    application/json:
                      example: {
                        "a": "test",
                        "b": "test"
                        }
                      schema:
                        $ref: '#/components/schemas/C'

      `,
      __dirname + '/foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'no-invalid-media-type-examples': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });

  it('should resolve a $ref in a schema with an $id against the file', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.1.0
        paths:
          /orders:
            get:
              responses:
                '200':
                  content:
                    application/json:
                      schema:
                        $ref: '#/components/schemas/Order'
                      examples:
                        valid:
                          value:
                            customer:
                              name: Alice
                            orderItem:
                              name: Latte
                        invalid:
                          value:
                            customer:
                              name: 1
                            orderItem:
                              name: 2
          /order-items:
            get:
              responses:
                '200':
                  content:
                    application/json:
                      schema:
                        $ref: '#/components/schemas/OrderItem'
                      example:
                        name: Latte
        components:
          schemas:
            Order:
              $id: https://api.cafe.redocly.com/schemas/order
              type: object
              properties:
                customer:
                  $id: https://api.cafe.redocly.com/schemas/customer
                  type: object
                  properties:
                    name:
                      $ref: '#/components/schemas/Name'
                orderItem:
                  $ref: '#/components/schemas/OrderItem'
            OrderItem:
              $id: https://api.cafe.redocly.com/schemas/order-item
              type: object
              properties:
                name:
                  $ref: '#/components/schemas/Name'
            Name:
              type: string
      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'no-invalid-media-type-examples': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "from": {
            "pointer": "#/paths/~1orders/get/responses/200/content/application~1json",
            "source": "foobar.yaml",
          },
          "location": [
            {
              "pointer": "#/paths/~1orders/get/responses/200/content/application~1json/examples/invalid/value/customer/name",
              "reportOnKey": false,
              "source": "foobar.yaml",
            },
          ],
          "message": "Example value must conform to the schema: \`name\` property type must be string.",
          "reference": "https://redocly.com/docs/cli/rules/oas/no-invalid-media-type-examples",
          "ruleId": "no-invalid-media-type-examples",
          "severity": "error",
          "suggest": [],
        },
        {
          "from": {
            "pointer": "#/paths/~1orders/get/responses/200/content/application~1json",
            "source": "foobar.yaml",
          },
          "location": [
            {
              "pointer": "#/paths/~1orders/get/responses/200/content/application~1json/examples/invalid/value/orderItem/name",
              "reportOnKey": false,
              "source": "foobar.yaml",
            },
          ],
          "message": "Example value must conform to the schema: \`name\` property type must be string.",
          "reference": "https://redocly.com/docs/cli/rules/oas/no-invalid-media-type-examples",
          "ruleId": "no-invalid-media-type-examples",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should accept a dereferenced schema that repeats an $id and an $anchor', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.1.0
        paths:
          /orders:
            get:
              responses:
                '200':
                  content:
                    application/json:
                      schema:
                        type: object
                        properties:
                          id:
                            $id: https://api.cafe.redocly.com/schemas/order-id
                            $anchor: orderId
                            type: string
                          previousId:
                            $id: https://api.cafe.redocly.com/schemas/order-id
                            $anchor: orderId
                            type: string
                      example:
                        id: order-2
                        previousId: order-1
      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'no-invalid-media-type-examples': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });

  it('should accept a dereferenced schema that repeats an $id and a $dynamicAnchor', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.1.0
        paths:
          /categories:
            get:
              responses:
                '200':
                  content:
                    application/json:
                      schema:
                        type: object
                        properties:
                          category:
                            $id: https://api.cafe.redocly.com/schemas/category
                            $dynamicAnchor: category
                            type: object
                            properties:
                              name:
                                type: string
                              parent:
                                $dynamicRef: '#category'
                          previousCategory:
                            $id: https://api.cafe.redocly.com/schemas/category
                            $dynamicAnchor: category
                            type: object
                            properties:
                              name:
                                type: string
                              parent:
                                $dynamicRef: '#category'
                      examples:
                        valid:
                          value:
                            category:
                              name: Latte
                              parent:
                                name: Coffee
                            previousCategory:
                              name: Espresso
                        invalid:
                          value:
                            category:
                              name: Latte
                              parent:
                                name: 1
                            previousCategory:
                              name: 2
      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'no-invalid-media-type-examples': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "from": {
            "pointer": "#/paths/~1categories/get/responses/200/content/application~1json",
            "source": "foobar.yaml",
          },
          "location": [
            {
              "pointer": "#/paths/~1categories/get/responses/200/content/application~1json/examples/invalid/value/category/parent/name",
              "reportOnKey": false,
              "source": "foobar.yaml",
            },
          ],
          "message": "Example value must conform to the schema: \`name\` property type must be string.",
          "reference": "https://redocly.com/docs/cli/rules/oas/no-invalid-media-type-examples",
          "ruleId": "no-invalid-media-type-examples",
          "severity": "error",
          "suggest": [],
        },
        {
          "from": {
            "pointer": "#/paths/~1categories/get/responses/200/content/application~1json",
            "source": "foobar.yaml",
          },
          "location": [
            {
              "pointer": "#/paths/~1categories/get/responses/200/content/application~1json/examples/invalid/value/previousCategory/name",
              "reportOnKey": false,
              "source": "foobar.yaml",
            },
          ],
          "message": "Example value must conform to the schema: \`name\` property type must be string.",
          "reference": "https://redocly.com/docs/cli/rules/oas/no-invalid-media-type-examples",
          "ruleId": "no-invalid-media-type-examples",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should check a recursive schema that has an $id inside it', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.1.0
        paths:
          /categories:
            get:
              responses:
                '200':
                  content:
                    application/json:
                      schema:
                        $ref: '#/components/schemas/Category'
                      examples:
                        valid:
                          value:
                            name: Latte
                            details:
                              parent:
                                name: Coffee
                        invalid:
                          value:
                            name: Latte
                            details:
                              parent:
                                name: 1
        components:
          schemas:
            Category:
              type: object
              properties:
                name:
                  type: string
                details:
                  $id: https://api.cafe.redocly.com/schemas/category-details
                  type: object
                  properties:
                    parent:
                      $ref: '#/components/schemas/Category'
      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'no-invalid-media-type-examples': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "from": {
            "pointer": "#/paths/~1categories/get/responses/200/content/application~1json",
            "source": "foobar.yaml",
          },
          "location": [
            {
              "pointer": "#/paths/~1categories/get/responses/200/content/application~1json/examples/invalid/value/details/parent/name",
              "reportOnKey": false,
              "source": "foobar.yaml",
            },
          ],
          "message": "Example value must conform to the schema: \`name\` property type must be string.",
          "reference": "https://redocly.com/docs/cli/rules/oas/no-invalid-media-type-examples",
          "ruleId": "no-invalid-media-type-examples",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should check a property named $id and an $id inside an enum value', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.1.0
        paths:
          /menu:
            get:
              responses:
                '200':
                  content:
                    application/json:
                      schema:
                        type: object
                        properties:
                          $id:
                            type: string
                          category:
                            enum:
                              - $id: drinks
                      examples:
                        valid:
                          value:
                            $id: latte
                            category:
                              $id: drinks
                        invalid:
                          value:
                            $id: 1
                            category: {}
      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'no-invalid-media-type-examples': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "from": {
            "pointer": "#/paths/~1menu/get/responses/200/content/application~1json",
            "source": "foobar.yaml",
          },
          "location": [
            {
              "pointer": "#/paths/~1menu/get/responses/200/content/application~1json/examples/invalid/value/$id",
              "reportOnKey": false,
              "source": "foobar.yaml",
            },
          ],
          "message": "Example value must conform to the schema: \`$id\` property type must be string.",
          "reference": "https://redocly.com/docs/cli/rules/oas/no-invalid-media-type-examples",
          "ruleId": "no-invalid-media-type-examples",
          "severity": "error",
          "suggest": [],
        },
        {
          "from": {
            "pointer": "#/paths/~1menu/get/responses/200/content/application~1json",
            "source": "foobar.yaml",
          },
          "location": [
            {
              "pointer": "#/paths/~1menu/get/responses/200/content/application~1json/examples/invalid/value/category",
              "reportOnKey": false,
              "source": "foobar.yaml",
            },
          ],
          "message": "Example value must conform to the schema: \`category\` property must be equal to one of the allowed values "[object Object]".",
          "reference": "https://redocly.com/docs/cli/rules/oas/no-invalid-media-type-examples",
          "ruleId": "no-invalid-media-type-examples",
          "severity": "error",
          "suggest": [
            {
              "$id": "drinks",
            },
          ],
        },
      ]
    `);
  });

  it('should keep a discriminator mapping with a key named id', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.0.3
        paths:
          /lookups:
            get:
              responses:
                '200':
                  content:
                    application/json:
                      schema:
                        $ref: '#/components/schemas/Lookup'
                      examples:
                        valid:
                          value:
                            kind: id
                            value: latte
                        invalid:
                          value:
                            kind: name
                            name: 1
        components:
          schemas:
            Lookup:
              oneOf:
                - $ref: '#/components/schemas/ById'
                - $ref: '#/components/schemas/ByName'
              discriminator:
                propertyName: kind
                mapping:
                  id: '#/components/schemas/ById'
                  name: '#/components/schemas/ByName'
            ById:
              type: object
              properties:
                kind:
                  type: string
                value:
                  type: string
            ByName:
              type: object
              properties:
                kind:
                  type: string
                name:
                  type: string
      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'no-invalid-media-type-examples': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "from": {
            "pointer": "#/paths/~1lookups/get/responses/200/content/application~1json",
            "source": "foobar.yaml",
          },
          "location": [
            {
              "pointer": "#/paths/~1lookups/get/responses/200/content/application~1json/examples/invalid/value/name",
              "reportOnKey": false,
              "source": "foobar.yaml",
            },
          ],
          "message": "Example value must conform to the schema: \`name\` property type must be string.",
          "reference": "https://redocly.com/docs/cli/rules/oas/no-invalid-media-type-examples",
          "ruleId": "no-invalid-media-type-examples",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should not throw for ajv throw', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.0.0
        paths:
          /pet:
            get:
              responses:
                200:
                  content:
                    application/json:
                      example: {}
                      schema:
                        nullable: true

      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'no-invalid-media-type-examples': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "from": {
            "pointer": "#/paths/~1pet/get/responses/200/content/application~1json",
            "source": "foobar.yaml",
          },
          "location": [
            {
              "pointer": "#/paths/~1pet/get/responses/200/content/application~1json/schema",
              "reportOnKey": false,
              "source": "foobar.yaml",
            },
          ],
          "message": "Example validation errored: "nullable" cannot be used without "type".",
          "reference": "https://redocly.com/docs/cli/rules/oas/no-invalid-media-type-examples",
          "ruleId": "no-invalid-media-type-examples",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should not report if allOf used with discriminator', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.0.0
        paths:
          /pet:
            get:
              responses:
                '200':
                  content:
                    application/json:
                      schema:
                        discriminator:
                          propertyName: powerSource
                          mapping: {}
                        allOf: []
                      examples:
                        first:
                          value: {}
      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'no-invalid-media-type-examples': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });

  it('should not report if only externalValue is set', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.0.0
        paths:
          /pet:
            get:
              responses:
                '200':
                  content:
                    application/json:
                      schema:
                        type: object
                        properties:
                          a:
                            type: string
                          b:
                            type: number
                      examples:
                        first:
                          externalValue: ./fixtures/external-value.yaml
      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'no-invalid-media-type-examples': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });

  it('should not report if value is valid and externalValue is also set', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.0.0
        paths:
          /pet:
            get:
              responses:
                '200':
                  content:
                    application/json:
                      schema:
                        type: object
                        properties:
                          a:
                            type: string
                          b:
                            type: number
                      examples:
                        first:
                          externalValue: https://localhost/example.json
                          value:
                            a: "A"
                            b: 0
      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'no-invalid-media-type-examples': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });

  it('should report invalid value when externalValue is also set', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.0.0
        paths:
          /pet:
            get:
              responses:
                '200':
                  content:
                    application/json:
                      schema:
                        type: object
                        properties:
                          a:
                            type: string
                          b:
                            type: number
                      examples:
                        first:
                          externalValue: https://localhost/example.json
                          value:
                            a: 0
                            b: "0"
      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'no-invalid-media-type-examples': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "from": {
            "pointer": "#/paths/~1pet/get/responses/200/content/application~1json",
            "source": "foobar.yaml",
          },
          "location": [
            {
              "pointer": "#/paths/~1pet/get/responses/200/content/application~1json/examples/first/value/a",
              "reportOnKey": false,
              "source": "foobar.yaml",
            },
          ],
          "message": "Example value must conform to the schema: \`a\` property type must be string.",
          "reference": "https://redocly.com/docs/cli/rules/oas/no-invalid-media-type-examples",
          "ruleId": "no-invalid-media-type-examples",
          "severity": "error",
          "suggest": [],
        },
        {
          "from": {
            "pointer": "#/paths/~1pet/get/responses/200/content/application~1json",
            "source": "foobar.yaml",
          },
          "location": [
            {
              "pointer": "#/paths/~1pet/get/responses/200/content/application~1json/examples/first/value/b",
              "reportOnKey": false,
              "source": "foobar.yaml",
            },
          ],
          "message": "Example value must conform to the schema: \`b\` property type must be number.",
          "reference": "https://redocly.com/docs/cli/rules/oas/no-invalid-media-type-examples",
          "ruleId": "no-invalid-media-type-examples",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should first report on unresolved ref rather than fail on validation', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.1.0
        paths:
          /groups:
            get:
              responses:
                '200':
                  content:
                    application/json:
                      schema:
                        type: string
                      examples:
                        example1:
                          $ref: '#/components/examples/NotExisting'
      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({
        rules: {
          'no-invalid-media-type-examples': 'warn',
          'no-unresolved-refs': 'error',
        },
      }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/paths/~1groups/get/responses/200/content/application~1json/examples/example1",
              "reportOnKey": false,
              "source": "foobar.yaml",
            },
          ],
          "message": "Can't resolve $ref",
          "reference": "https://redocly.com/docs/cli/rules/oas/no-unresolved-refs",
          "ruleId": "no-unresolved-refs",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should report additional properties by default for example', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.0.0
        paths:
          /pet:
            get:
              responses:
                200:
                  content:
                    application/json:
                      example:
                        color: "red"
                        model: "sedan"
                        extraProperty: "allowed by default"
                      schema:
                        type: object
                        properties:
                          color:
                            type: string
                          model:
                            type: string
      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({
        rules: {
          'no-invalid-media-type-examples': 'error',
        },
      }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "from": {
            "pointer": "#/paths/~1pet/get/responses/200/content/application~1json",
            "source": "foobar.yaml",
          },
          "location": [
            {
              "pointer": "#/paths/~1pet/get/responses/200/content/application~1json/example/extraProperty",
              "reportOnKey": true,
              "source": "foobar.yaml",
            },
          ],
          "message": "Example value must conform to the schema: must NOT have unevaluated properties \`extraProperty\`.",
          "reference": "https://redocly.com/docs/cli/rules/oas/no-invalid-media-type-examples",
          "ruleId": "no-invalid-media-type-examples",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should not crash when examples in not an object', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.2.0
        paths:
          /:
            get:
              responses:
                200:
                  content:
                    application/json:
                      schema:
                        type: string
                      examples: Wrong multiple example
                    application+nested/json:
                      schema:
                        type: string
                      examples: 
                        test: Wrong nested example

      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({
        rules: { 'no-invalid-media-type-examples': 'error' },
      }),
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });

  it('should report on invalid dataValue in examples (OAS 3.2)', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.2.0
        paths:
          /pet:
            get:
              responses:
                '200':
                  content:
                    application/json:
                      schema:
                        type: object
                        properties:
                          a:
                            type: string
                          b:
                            type: number
                      examples:
                        first:
                          dataValue:
                            a: 0
                            b: "0"
      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'no-invalid-media-type-examples': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "from": {
            "pointer": "#/paths/~1pet/get/responses/200/content/application~1json",
            "source": "foobar.yaml",
          },
          "location": [
            {
              "pointer": "#/paths/~1pet/get/responses/200/content/application~1json/examples/first/dataValue/a",
              "reportOnKey": false,
              "source": "foobar.yaml",
            },
          ],
          "message": "Example value must conform to the schema: \`a\` property type must be string.",
          "reference": "https://redocly.com/docs/cli/rules/oas/no-invalid-media-type-examples",
          "ruleId": "no-invalid-media-type-examples",
          "severity": "error",
          "suggest": [],
        },
        {
          "from": {
            "pointer": "#/paths/~1pet/get/responses/200/content/application~1json",
            "source": "foobar.yaml",
          },
          "location": [
            {
              "pointer": "#/paths/~1pet/get/responses/200/content/application~1json/examples/first/dataValue/b",
              "reportOnKey": false,
              "source": "foobar.yaml",
            },
          ],
          "message": "Example value must conform to the schema: \`b\` property type must be number.",
          "reference": "https://redocly.com/docs/cli/rules/oas/no-invalid-media-type-examples",
          "ruleId": "no-invalid-media-type-examples",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should not report on valid dataValue (OAS 3.2)', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.2.0
        paths:
          /pet:
            get:
              responses:
                '200':
                  content:
                    application/json:
                      schema:
                        type: object
                        properties:
                          a:
                            type: string
                          b:
                            type: number
                      examples:
                        first:
                          dataValue:
                            a: "string"
                            b: 13
      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'no-invalid-media-type-examples': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });

  it('should validate dataValue referenced via $ref (OAS 3.2)', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.2.0
        components:
          examples:
            bad:
              dataValue:
                a: 23
        paths:
          /pet:
            get:
              responses:
                '200':
                  content:
                    application/json:
                      schema:
                        type: object
                        properties:
                          a:
                            type: string
                      examples:
                        first:
                          $ref: '#/components/examples/bad'
      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'no-invalid-media-type-examples': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "from": {
            "pointer": "#/paths/~1pet/get/responses/200/content/application~1json",
            "source": "foobar.yaml",
          },
          "location": [
            {
              "pointer": "#/components/examples/bad/dataValue/a",
              "reportOnKey": false,
              "source": "foobar.yaml",
            },
          ],
          "message": "Example value must conform to the schema: \`a\` property type must be string.",
          "reference": "https://redocly.com/docs/cli/rules/oas/no-invalid-media-type-examples",
          "ruleId": "no-invalid-media-type-examples",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should not report a valid binary dataValue (OAS 3.2)', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.2.0
        paths:
          /pet:
            get:
              responses:
                '200':
                  content:
                    image/png:
                      schema:
                        type: string
                        contentEncoding: base64
                        contentMediaType: image/png
                      examples:
                        first:
                          dataValue: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M8AAAMBAQDJ/pLvAAAAAElFTkSuQmCC"
      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'no-invalid-media-type-examples': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });

  it('should not fail on the formatMinimum keyword', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.1.0
        paths:
          /orders/{orderId}:
            get:
              responses:
                '200':
                  content:
                    application/json:
                      schema:
                        type: object
                        properties:
                          createdAt:
                            type: string
                            format: date-time
                            formatMinimum: '2020-01-01T00:00:00Z'
                      example:
                        createdAt: '2026-01-15T09:30:00Z'
      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'no-invalid-media-type-examples': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });

  it('should accept a local host in the url format', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.1.0
        paths:
          /menu/{menuItemId}:
            get:
              responses:
                '200':
                  content:
                    application/json:
                      schema:
                        type: object
                        properties:
                          photoUrl:
                            type: string
                            format: url
                      example:
                        photoUrl: http://localhost:8080/menu-item-images/tiramisu
      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'no-invalid-media-type-examples': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });

  it('should check a nested object against the properties of all allOf branches', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.0.0
        paths:
          /orders/{orderId}:
            get:
              responses:
                '200':
                  content:
                    application/json:
                      schema:
                        $ref: '#/components/schemas/OrderDetails'
                      examples:
                        valid:
                          value:
                            customer:
                              email: ada@cafe.redocly.com
                            delivery:
                              address: 1 Main Street
                              courier: Bob
                            orderItems:
                              - quantity: 1
                            parentOrder:
                              customer:
                                email: ada@cafe.redocly.com
                        invalid:
                          value:
                            customer:
                              email: ada@cafe.redocly.com
                              nickname: Countess
        components:
          schemas:
            Order:
              properties:
                parentOrder:
                  $ref: '#/components/schemas/Order'
                customer:
                  properties:
                    name: {}
                    email: {}
                delivery:
                  additionalProperties: true
                orderItems:
                  items:
                    properties:
                      menuItemId: {}
                      quantity: {}
            OrderDetails:
              allOf:
                - $ref: '#/components/schemas/Order'
                - properties:
                    parentOrder:
                      $ref: '#/components/schemas/OrderDetails'
                    customer:
                      properties:
                        name: {}
                    delivery:
                      properties:
                        address: {}
                    orderItems:
                      items:
                        properties:
                          menuItemId: {}
      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'no-invalid-media-type-examples': 'error' } }),
    });

    expect(
      replaceSourceWithRef(results).map((problem) => [problem.message, problem.location[0].pointer])
    ).toMatchInlineSnapshot(`
      [
        [
          "Example value must conform to the schema: \`customer\` property must NOT have unevaluated properties \`nickname\`.",
          "#/paths/~1orders~1{orderId}/get/responses/200/content/application~1json/examples/invalid/value/customer/nickname",
        ],
        [
          "Example value must conform to the schema: \`customer\` property must NOT have unevaluated properties \`nickname\`.",
          "#/paths/~1orders~1{orderId}/get/responses/200/content/application~1json/examples/invalid/value/customer/nickname",
        ],
      ]
    `);
  });
});

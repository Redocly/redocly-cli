import { outdent } from 'outdent';

import { parseYamlToDocument, replaceSourceWithRef } from '../../../../__tests__/utils.js';
import { createConfig } from '../../../config/index.js';
import { lintDocument } from '../../../lint.js';
import { BaseResolver } from '../../../resolve.js';

describe('Oas3 struct', () => {
  it('should report missing schema property', async () => {
    const document = parseYamlToDocument(
      outdent`
      openapi: 3.0.0
      paths:
        '/test':
          get:
            summary: Gets a specific pet
            parameters:
            - name: petId
              in: path
            responses:
              200:
                description: Ok
        `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { struct: 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "from": undefined,
          "location": [
            {
              "pointer": "#/",
              "reportOnKey": true,
              "source": "foobar.yaml",
            },
          ],
          "message": "The field \`info\` must be present on this level.",
          "ruleId": "struct",
          "severity": "error",
          "suggest": [],
        },
        {
          "from": undefined,
          "location": [
            {
              "pointer": "#/paths/~1test/get/parameters/0",
              "reportOnKey": true,
              "source": "foobar.yaml",
            },
          ],
          "message": "Must contain at least one of the following fields: schema, content.",
          "ruleId": "struct",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should report with "referenced from"', async () => {
    const document = parseYamlToDocument(
      outdent`
      openapi: 3.0.0
      components:
        requestBodies:
          TestRequestBody:
            content:
              application/json:
                schema:
                  type: object
        schemas:
          TestSchema:
            title: TestSchema
            allOf:
              - $ref: "#/components/requestBodies/TestRequestBody"
        `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { struct: 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "from": undefined,
          "location": [
            {
              "pointer": "#/",
              "reportOnKey": true,
              "source": "foobar.yaml",
            },
          ],
          "message": "The field \`paths\` must be present on this level.",
          "ruleId": "struct",
          "severity": "error",
          "suggest": [],
        },
        {
          "from": undefined,
          "location": [
            {
              "pointer": "#/",
              "reportOnKey": true,
              "source": "foobar.yaml",
            },
          ],
          "message": "The field \`info\` must be present on this level.",
          "ruleId": "struct",
          "severity": "error",
          "suggest": [],
        },
        {
          "from": {
            "pointer": "#/components/schemas/TestSchema/allOf/0",
            "source": "foobar.yaml",
          },
          "location": [
            {
              "pointer": "#/components/requestBodies/TestRequestBody/content",
              "reportOnKey": true,
              "source": "foobar.yaml",
            },
          ],
          "message": "Property \`content\` is not expected here.",
          "ruleId": "struct",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should report on nullable without type', async () => {
    const document = parseYamlToDocument(
      outdent`
      openapi: 3.0.0
      components:
        requestBodies:
          TestRequestBody:
            content:
              application/json:
                schema:
                  nullable: true
        `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'nullable-type-sibling': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/components/requestBodies/TestRequestBody/content/application~1json/schema/nullable",
              "reportOnKey": false,
              "source": "foobar.yaml",
            },
          ],
          "message": "The \`type\` field must be defined when the \`nullable\` field is used.",
          "reference": "https://redocly.com/docs/cli/rules/oas/nullable-type-sibling",
          "ruleId": "nullable-type-sibling",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should report on nullable with type defined in allOf', async () => {
    const document = parseYamlToDocument(
      outdent`
      openapi: 3.0.0
      components:
        requestBodies:
          TestRequestBody:
            content:
              application/json:
                schema:
                  nullable: true
                  allOf:
                    - $ref: "#/components/requestBodies/TestSchema"
          schemas:
            TestSchema:
              title: TestSchema
              type: object
        `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'nullable-type-sibling': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/components/requestBodies/TestRequestBody/content/application~1json/schema/nullable",
              "reportOnKey": false,
              "source": "foobar.yaml",
            },
          ],
          "message": "The \`type\` field must be defined when the \`nullable\` field is used.",
          "reference": "https://redocly.com/docs/cli/rules/oas/nullable-type-sibling",
          "ruleId": "nullable-type-sibling",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should not report on nullable with type defined', async () => {
    const document = parseYamlToDocument(
      outdent`
      openapi: 3.0.0
      components:
        requestBodies:
          TestRequestBody:
            content:
              application/json:
                schema:
                  nullable: true
                  type: object
        `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'nullable-type-sibling': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });

  it('should not report on nullable without type with the struct rule', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.0.0
        components:
          requestBodies:
            TestRequestBody:
              content:
                application/json:
                  schema:
                    nullable: true
        `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { struct: 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "from": undefined,
          "location": [
            {
              "pointer": "#/",
              "reportOnKey": true,
              "source": "foobar.yaml",
            },
          ],
          "message": "The field \`paths\` must be present on this level.",
          "ruleId": "struct",
          "severity": "error",
          "suggest": [],
        },
        {
          "from": undefined,
          "location": [
            {
              "pointer": "#/",
              "reportOnKey": true,
              "source": "foobar.yaml",
            },
          ],
          "message": "The field \`info\` must be present on this level.",
          "ruleId": "struct",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should not report on SpecExtension with additionalProperties', async () => {
    const document = parseYamlToDocument(
      outdent`
      openapi: 3.0.0
      x-foo:
        prop: bar
      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { struct: 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "from": undefined,
          "location": [
            {
              "pointer": "#/",
              "reportOnKey": true,
              "source": "foobar.yaml",
            },
          ],
          "message": "The field \`paths\` must be present on this level.",
          "ruleId": "struct",
          "severity": "error",
          "suggest": [],
        },
        {
          "from": undefined,
          "location": [
            {
              "pointer": "#/",
              "reportOnKey": true,
              "source": "foobar.yaml",
            },
          ],
          "message": "The field \`info\` must be present on this level.",
          "ruleId": "struct",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should report the fields that a Header Object does not allow', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.0.4
        info:
          title: Redocly Cafe
          version: 1.0.0
        paths:
          /orders:
            get:
              responses:
                '200':
                  description: OK
                  headers:
                    X-Rate-Limit-Remaining:
                      schema:
                        type: integer
                      allowReserved: true
                      allowEmptyValue: true
      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { struct: 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "from": undefined,
          "location": [
            {
              "pointer": "#/paths/~1orders/get/responses/200/headers/X-Rate-Limit-Remaining/allowReserved",
              "reportOnKey": true,
              "source": "foobar.yaml",
            },
          ],
          "message": "Property \`allowReserved\` is not expected here.",
          "ruleId": "struct",
          "severity": "error",
          "suggest": [],
        },
        {
          "from": undefined,
          "location": [
            {
              "pointer": "#/paths/~1orders/get/responses/200/headers/X-Rate-Limit-Remaining/allowEmptyValue",
              "reportOnKey": true,
              "source": "foobar.yaml",
            },
          ],
          "message": "Property \`allowEmptyValue\` is not expected here.",
          "ruleId": "struct",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });
});

describe('Oas3.1 struct', () => {
  it('should report with "type can be one of the following only"', async () => {
    const document = parseYamlToDocument(
      outdent`
      openapi: 3.1.0
      info:
        version: 1.0.0
        title: Example.com
        description: info,
        license:
          name: Apache 2.0
          url: 'http://www.apache.org/licenses/LICENSE-2.0.html'
      components:
        schemas:
          TestSchema:
            title: TestSchema
            description: Property name's description
            type: test
        `
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { struct: 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "from": undefined,
          "location": [
            {
              "pointer": "#/components/schemas/TestSchema/type",
              "reportOnKey": false,
              "source": "",
            },
          ],
          "message": "\`type\` can be one of the following only: "object", "array", "string", "number", "integer", "boolean", "null".",
          "ruleId": "struct",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should report with unknown type in type`s list', async () => {
    const document = parseYamlToDocument(
      outdent`
      openapi: 3.1.0
      info:
        version: 1.0.0
        title: Example.com
        description: info,
        license:
          name: Apache 2.0
          url: 'http://www.apache.org/licenses/LICENSE-2.0.html'
      components:
        schemas:
          TestSchema:
            title: TestSchema
            description: Property name's description
            type:
              - string
              - foo
        `
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { struct: 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "from": undefined,
          "location": [
            {
              "pointer": "#/components/schemas/TestSchema/type/1",
              "reportOnKey": false,
              "source": "",
            },
          ],
          "message": "\`type\` can be one of the following only: "object", "array", "string", "number", "integer", "boolean", "null".",
          "ruleId": "struct",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should report about `type: null` and not report `type: "null"`', async () => {
    const document = parseYamlToDocument(
      outdent`
      openapi: 3.1.0
      info:
        version: 1.0.0
        title: Example.com
        description: info,
        license:
          name: Apache 2.0
          url: 'http://www.apache.org/licenses/LICENSE-2.0.html'
      components:
        schemas:
          WrongType:
            type: null
          CorrectType:
            type: "null"
          WrongArrayType:
            type:
              - null
              - string
          CorrectArrayType:
            type:
              - 'null'
              - string
        `
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { struct: 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "from": undefined,
          "location": [
            {
              "pointer": "#/components/schemas/WrongType/type",
              "reportOnKey": false,
              "source": "",
            },
          ],
          "message": "\`type\` can be one of the following only: "object", "array", "string", "number", "integer", "boolean", "null".",
          "ruleId": "struct",
          "severity": "error",
          "suggest": [
            "object",
            "array",
            "string",
            "number",
            "integer",
            "boolean",
            "null",
          ],
        },
        {
          "from": undefined,
          "location": [
            {
              "pointer": "#/components/schemas/WrongArrayType/type/0",
              "reportOnKey": false,
              "source": "",
            },
          ],
          "message": "\`type\` can be one of the following only: "object", "array", "string", "number", "integer", "boolean", "null".",
          "ruleId": "struct",
          "severity": "error",
          "suggest": [
            "object",
            "array",
            "string",
            "number",
            "integer",
            "boolean",
            "null",
          ],
        },
      ]
    `);
  });

  it('should not report on SpecExtension with additionalProperties', async () => {
    const document = parseYamlToDocument(
      outdent`
      openapi: 3.1.0
      info:
        x-logo:
          url: 'https://redocly.github.io/redoc/example-logo.svg'
          backgroundColor: '#FFFFFF'
          altText: 'Example logo'
      x-foo:
        prop: bar
      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { struct: 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "from": undefined,
          "location": [
            {
              "pointer": "#/",
              "reportOnKey": true,
              "source": "foobar.yaml",
            },
          ],
          "message": "Must contain at least one of the following fields: paths, components, webhooks.",
          "ruleId": "struct",
          "severity": "error",
          "suggest": [],
        },
        {
          "from": undefined,
          "location": [
            {
              "pointer": "#/info",
              "reportOnKey": true,
              "source": "foobar.yaml",
            },
          ],
          "message": "The field \`title\` must be present on this level.",
          "ruleId": "struct",
          "severity": "error",
          "suggest": [],
        },
        {
          "from": undefined,
          "location": [
            {
              "pointer": "#/info",
              "reportOnKey": true,
              "source": "foobar.yaml",
            },
          ],
          "message": "The field \`version\` must be present on this level.",
          "ruleId": "struct",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should not report on boolean schemas', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.1.0
        info:
          title: Redocly Cafe
          version: 1.0.0
        paths:
          /orders:
            get:
              parameters:
                - name: filter
                  in: query
                  schema: true
              responses:
                '200':
                  description: OK
                  content:
                    application/json:
                      schema:
                        $ref: '#/components/schemas/OrderMetadata'
        components:
          schemas:
            OrderMetadata: true
            Order:
              type: object
              not: false
              allOf:
                - true
              $defs:
                Unavailable: false
      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({
        rules: { struct: 'error', 'nullable-type-sibling': 'error' },
      }),
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });

  it('should flag invalid dependentSchemas', async () => {
    const document = parseYamlToDocument(
      outdent`
      openapi: 3.1.0
      info:
        version: 1.0.0
        title: Example.com
        description: info,
        license:
          name: Apache 2.0
          url: 'http://www.apache.org/licenses/LICENSE-2.0.html'
      components:
        schemas:
          withInvalidDependentSchemas:
            dependentSchemas:
              - invalid1
              - invalid2
      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { struct: 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "from": undefined,
          "location": [
            {
              "pointer": "#/components/schemas/withInvalidDependentSchemas/dependentSchemas",
              "reportOnKey": false,
              "source": "foobar.yaml",
            },
          ],
          "message": "Expected type \`SchemaMap\` (object) but got \`array\`",
          "ruleId": "struct",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });
});

describe('Oas3.2 struct', () => {
  it('should not report on a cookie parameter with the cookie style', async () => {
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
              parameters:
                - name: preferences
                  in: cookie
                  style: cookie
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
      config: await createConfig({ rules: { struct: 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });

  it('should report allowReserved in a Header Object', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.2.0
        info:
          title: Redocly Cafe
          version: 1.0.0
        paths:
          /orders:
            get:
              responses:
                '200':
                  description: OK
                  headers:
                    X-Rate-Limit-Remaining:
                      schema:
                        type: integer
                      allowReserved: true
      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { struct: 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "from": undefined,
          "location": [
            {
              "pointer": "#/paths/~1orders/get/responses/200/headers/X-Rate-Limit-Remaining/allowReserved",
              "reportOnKey": true,
              "source": "foobar.yaml",
            },
          ],
          "message": "Property \`allowReserved\` is not expected here.",
          "ruleId": "struct",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should report an openapi field that is not a version number', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.2.x
        info:
          title: Redocly Cafe
          version: 1.0.0
        paths: {}
      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { struct: 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "from": undefined,
          "location": [
            {
              "pointer": "#/openapi",
              "reportOnKey": false,
              "source": "foobar.yaml",
            },
          ],
          "message": "The "openapi" field must match the pattern "^3\\.2\\.\\d+(-.+)?$".",
          "ruleId": "struct",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should report a $self with a fragment identifier', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.2.0
        $self: https://cafe.cloud.redocly.com/openapi.yaml#/paths
        info:
          title: Redocly Cafe
          version: 1.0.0
        paths: {}
      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { struct: 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "from": undefined,
          "location": [
            {
              "pointer": "#/$self",
              "reportOnKey": false,
              "source": "foobar.yaml",
            },
          ],
          "message": "The \`$self\` field must not contain a fragment identifier (the part that starts with \`#\`).",
          "ruleId": "struct",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });
});

describe('AsyncAPI bindings struct', () => {
  it('should not report on valid bindings', async () => {
    const document = parseYamlToDocument(
      outdent`
        asyncapi: 3.0.0
        info:
          title: Test
          version: 1.0.0
        channels:
          events:
            address: events
            bindings:
              sns:
                name: events
                ordering:
                  type: FIFO
              sqs:
                queue:
                  name: events-queue
                  fifoQueue: true
              pulsar:
                namespace: staging
                persistence: persistent
            messages:
              Event:
                payload:
                  type: object
                bindings:
                  googlepubsub:
                    schema:
                      name: projects/example/schemas/event
        operations:
          receiveEvent:
            action: receive
            channel:
              $ref: '#/channels/events'
            bindings:
              ros2:
                role: subscriber
      `,
      'asyncapi.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { struct: 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });

  it('should report on invalid binding contents', async () => {
    const document = parseYamlToDocument(
      outdent`
        asyncapi: 3.1.0
        info:
          title: Test
          version: 1.0.0
        channels:
          events:
            bindings:
              sns:
                name: events
                ordering:
                  type: fifo
              sqs:
                queue:
                  fifoQueue: true
              pulsar:
                namespace: staging
                persistence: sometimes
              ros2:
                qos: 10
      `,
      'asyncapi.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { struct: 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "from": undefined,
          "location": [
            {
              "pointer": "#/channels/events/bindings/sns/ordering/type",
              "reportOnKey": false,
              "source": "asyncapi.yaml",
            },
          ],
          "message": "\`type\` can be one of the following only: "standard", "FIFO".",
          "ruleId": "struct",
          "severity": "error",
          "suggest": [],
        },
        {
          "from": undefined,
          "location": [
            {
              "pointer": "#/channels/events/bindings/sqs/queue",
              "reportOnKey": true,
              "source": "asyncapi.yaml",
            },
          ],
          "message": "The field \`name\` must be present on this level.",
          "ruleId": "struct",
          "severity": "error",
          "suggest": [],
        },
        {
          "from": undefined,
          "location": [
            {
              "pointer": "#/channels/events/bindings/pulsar/persistence",
              "reportOnKey": false,
              "source": "asyncapi.yaml",
            },
          ],
          "message": "\`persistence\` can be one of the following only: "persistent", "non-persistent".",
          "ruleId": "struct",
          "severity": "error",
          "suggest": [],
        },
        {
          "from": undefined,
          "location": [
            {
              "pointer": "#/channels/events/bindings/ros2/qos",
              "reportOnKey": true,
              "source": "asyncapi.yaml",
            },
          ],
          "message": "Property \`qos\` is not expected here.",
          "ruleId": "struct",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should not report on unknown binding protocols', async () => {
    const document = parseYamlToDocument(
      outdent`
        asyncapi: 3.0.0
        info:
          title: Test
          version: 1.0.0
        channels:
          events:
            bindings:
              fancyProtocol:
                anything: goes
      `,
      'asyncapi.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { struct: 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });

  it('should not report $ref on a referenced schema with sibling keywords', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.1.0
        info:
          title: Test
          version: 1.0.0
        paths: {}
        components:
          schemas:
            Composed:
              $ref: '#/components/schemas/Base'
              title: Composed
            Base:
              type: object
            Usage:
              $ref: '#/components/schemas/Composed'
      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { struct: 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });
});

describe('Overlay struct', () => {
  it('should not report on Overlay 1.1 fields', async () => {
    const document = parseYamlToDocument(
      outdent`
        overlay: 1.1.0
        info:
          title: Public API
          version: 1.0.0
          description: Hides internal operations.
        actions:
          - target: $.paths['/public-tickets']
            copy: $.paths['/tickets']
      `,
      'overlay.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { struct: 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });

  it('should not report on Overlay 1.2 reusable actions', async () => {
    const document = parseYamlToDocument(
      outdent`
        overlay: 1.2.0
        $self: https://example.com/overlays/errors.yaml
        info:
          title: Error responses
          version: 1.0.0
        components:
          actions:
            errorResponse:
              description: Adds an error response to the operation
              fields:
                update:
                  '404':
                    description: Not Found
        actions:
          - $ref: '#/components/actions/errorResponse'
            target: $.paths['/items'].get.responses
      `,
      'overlay.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { struct: 'error', 'no-unresolved-refs': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });
});

describe('Arazzo struct', () => {
  it.each(['1.0.1', '1.1.0'])(
    'should check the `x-serverUrl` of a source description without a type in Arazzo %s',
    async (version) => {
      const document = parseYamlToDocument(
        outdent`
          arazzo: ${version}
          info:
            title: Cafe workflows
            version: 1.0.0
          sourceDescriptions:
            - name: cafe-api
              url: cafe.yaml
              x-serverUrl: 123
          workflows:
            - workflowId: list-menu
              steps:
                - stepId: list-menu-items
                  operationId: cafe-api.listMenuItems
        `,
        'arazzo.yaml'
      );

      const results = await lintDocument({
        externalRefResolver: new BaseResolver(),
        document,
        config: await createConfig({ rules: { struct: 'error' } }),
      });

      expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
        [
          {
            "from": undefined,
            "location": [
              {
                "pointer": "#/sourceDescriptions/0/x-serverUrl",
                "reportOnKey": false,
                "source": "arazzo.yaml",
              },
            ],
            "message": "Expected type \`string\` but got \`integer\`.",
            "ruleId": "struct",
            "severity": "error",
            "suggest": [],
          },
        ]
      `);
    }
  );

  it('should report a workflow with an empty steps list', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: 1.0.1
        info:
          title: Cafe workflows
          version: 1.0.0
        sourceDescriptions:
          - name: cafe-api
            type: openapi
            url: cafe.yaml
        workflows:
          - workflowId: list-menu
            steps:
              - stepId: list-menu-items
                operationId: cafe-api.listMenuItems
          - workflowId: place-order
            steps: []
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { struct: 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "from": undefined,
          "location": [
            {
              "pointer": "#/workflows/1/steps",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "The \`steps\` list must have at least one entry.",
          "ruleId": "struct",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should report an empty workflows list', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: 1.0.1
        info:
          title: Cafe workflows
          version: 1.0.0
        sourceDescriptions:
          - name: cafe-api
            type: openapi
            url: cafe.yaml
        workflows: []
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { struct: 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "from": undefined,
          "location": [
            {
              "pointer": "#/workflows",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "The \`workflows\` list must have at least one entry.",
          "ruleId": "struct",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should report an empty successCriteria list and an empty criteria list of a success action', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: 1.0.1
        info:
          title: Cafe workflows
          version: 1.0.0
        sourceDescriptions:
          - name: cafe-api
            type: openapi
            url: cafe.yaml
        workflows:
          - workflowId: list-menu
            steps:
              - stepId: list-menu-items
                operationId: cafe-api.listMenuItems
                successCriteria: []
                onSuccess:
                  - name: finish
                    type: end
                    criteria: []
                onFailure:
                  - name: stop
                    type: end
                    criteria: []
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { struct: 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "from": undefined,
          "location": [
            {
              "pointer": "#/workflows/0/steps/0/successCriteria",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "The \`successCriteria\` list must have at least one entry.",
          "ruleId": "struct",
          "severity": "error",
          "suggest": [],
        },
        {
          "from": undefined,
          "location": [
            {
              "pointer": "#/workflows/0/steps/0/onSuccess/0/criteria",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "The \`criteria\` list must have at least one entry.",
          "ruleId": "struct",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should report a step with an empty dependsOn list in Arazzo 1.1.0', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: 1.1.0
        info:
          title: Cafe workflows
          version: 1.0.0
        sourceDescriptions:
          - name: cafe-api
            type: openapi
            url: cafe.yaml
        workflows:
          - workflowId: place-order
            steps:
              - stepId: create-order
                operationId: cafe-api.createOrder
              - stepId: get-order
                operationId: cafe-api.getOrderById
                dependsOn: []
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { struct: 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "from": undefined,
          "location": [
            {
              "pointer": "#/workflows/0/steps/1/dependsOn",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "The \`dependsOn\` list must have at least one entry.",
          "ruleId": "struct",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should report a criterion that has a type and no context', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: 1.0.1
        info:
          title: Cafe workflows
          version: 1.0.0
        sourceDescriptions:
          - name: cafe-api
            type: openapi
            url: cafe.yaml
        workflows:
          - workflowId: list-menu
            steps:
              - stepId: list-menu-items
                operationId: cafe-api.listMenuItems
                successCriteria:
                  - condition: $statusCode == 200
                  - context: $response.body
                    condition: $.items[?(@.category == 'beverage')]
                    type: jsonpath
                  - condition: ^200$
                    type: regex
                  - condition: $statusCode == 200
                    type: simple
                onFailure:
                  - name: stop
                    type: end
                    criteria:
                      - condition: $.title
                        type:
                          type: jsonpath
                          version: draft-goessner-dispatch-jsonpath-00
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { struct: 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "from": undefined,
          "location": [
            {
              "pointer": "#/workflows/0/steps/0/successCriteria/2",
              "reportOnKey": true,
              "source": "arazzo.yaml",
            },
          ],
          "message": "The field \`context\` must be present on this level.",
          "ruleId": "struct",
          "severity": "error",
          "suggest": [],
        },
        {
          "from": undefined,
          "location": [
            {
              "pointer": "#/workflows/0/steps/0/successCriteria/3",
              "reportOnKey": true,
              "source": "arazzo.yaml",
            },
          ],
          "message": "The field \`context\` must be present on this level.",
          "ruleId": "struct",
          "severity": "error",
          "suggest": [],
        },
        {
          "from": undefined,
          "location": [
            {
              "pointer": "#/workflows/0/steps/0/onFailure/0/criteria/0",
              "reportOnKey": true,
              "source": "arazzo.yaml",
            },
          ],
          "message": "The field \`context\` must be present on this level.",
          "ruleId": "struct",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should report a criterion that has a type and no context in Arazzo 1.1.0', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: 1.1.0
        info:
          title: Cafe workflows
          version: 1.0.0
        sourceDescriptions:
          - name: cafe-api
            type: openapi
            url: cafe.yaml
        workflows:
          - workflowId: list-menu
            steps:
              - stepId: list-menu-items
                operationId: cafe-api.listMenuItems
                successCriteria:
                  - condition: $.items[?(@.category == 'beverage')]
                    type:
                      type: jsonpath
                      version: rfc9535
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { struct: 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "from": undefined,
          "location": [
            {
              "pointer": "#/workflows/0/steps/0/successCriteria/0",
              "reportOnKey": true,
              "source": "arazzo.yaml",
            },
          ],
          "message": "The field \`context\` must be present on this level.",
          "ruleId": "struct",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should not report a request body that has replacements and no payload', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: 1.0.1
        info:
          title: Cafe workflows
          version: 1.0.0
        sourceDescriptions:
          - name: cafe-api
            type: openapi
            url: cafe.yaml
        workflows:
          - workflowId: place-order
            steps:
              - stepId: create-order
                operationId: cafe-api.createOrder
                requestBody:
                  contentType: application/json
                  replacements:
                    - target: /customerName
                      value: $inputs.customerName
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { struct: 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });

  it('should not report a request body that has replacements and no payload in Arazzo 1.1.0', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: 1.1.0
        info:
          title: Cafe workflows
          version: 1.0.0
        sourceDescriptions:
          - name: cafe-api
            type: openapi
            url: cafe.yaml
        workflows:
          - workflowId: place-order
            steps:
              - stepId: create-order
                operationId: cafe-api.createOrder
                requestBody:
                  contentType: application/json
                  replacements:
                    - target: /orderItems/0/menuItemId
                      value:
                        context: $inputs.menuItem
                        selector: $.id
                        type:
                          type: jsonpath
                          version: rfc9535
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { struct: 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });

  it('should not report a literal payload that has the field names of a selector object in Arazzo 1.1.0', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: 1.1.0
        info:
          title: Cafe workflows
          version: 1.0.0
        sourceDescriptions:
          - name: cafe-api
            type: openapi
            url: cafe.yaml
        workflows:
          - workflowId: place-order
            steps:
              - stepId: create-order
                operationId: cafe-api.createOrder
                requestBody:
                  contentType: application/json
                  payload:
                    context: kitchen
                    selector: '#espresso'
                    type: css
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({
        rules: { struct: 'error', 'spec-no-invalid-runtime-expressions': 'error' },
      }),
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });

  it('should not report replacements with literal values of any type in Arazzo 1.1.0', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: 1.1.0
        info:
          title: Cafe workflows
          version: 1.0.0
        sourceDescriptions:
          - name: cafe-api
            type: openapi
            url: cafe.yaml
        workflows:
          - workflowId: place-order
            steps:
              - stepId: create-order
                operationId: cafe-api.createOrder
                requestBody:
                  contentType: application/json
                  replacements:
                    - target: /count
                      value: 42
                    - target: /price
                      value: 12.5
                    - target: /enabled
                      value: true
                    - target: /disabled
                      value: false
                    - target: /items
                      value:
                        - 1
                        - two
                        - null
                        - nested: true
                    - target: /metadata
                      value:
                        label: example
                        count: 42
                    - target: /emptyArray
                      value: []
                    - target: /emptyObject
                      value: {}
                    - target: /optional
                      value: null
                    - target: /status
                      value: completed
                    - target: /customerName
                      value: $inputs.customerName
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { struct: 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });

  it('should report an arazzo field that is not a version number', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: 1.0.x
        info:
          title: Cafe workflows
          version: 1.0.0
        sourceDescriptions:
          - name: cafe-api
            type: openapi
            url: cafe.yaml
        workflows:
          - workflowId: list-menu
            steps:
              - stepId: list-menu-items
                operationId: cafe-api.listMenuItems
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { struct: 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "from": undefined,
          "location": [
            {
              "pointer": "#/arazzo",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "The "arazzo" field must match the pattern "^1\\.0\\.\\d+(-.+)?$".",
          "ruleId": "struct",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should report an arazzo field that is not a version number in Arazzo 1.1', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: 1.1.x
        info:
          title: Cafe workflows
          version: 1.0.0
        sourceDescriptions:
          - name: cafe-api
            type: openapi
            url: cafe.yaml
        workflows:
          - workflowId: list-menu
            steps:
              - stepId: list-menu-items
                operationId: cafe-api.listMenuItems
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { struct: 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "from": undefined,
          "location": [
            {
              "pointer": "#/arazzo",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "The "arazzo" field must match the pattern "^1\\.1\\.\\d+(-.+)?$".",
          "ruleId": "struct",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });
});

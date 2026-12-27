import { outdent } from 'outdent';

import { parseYamlToDocument, replaceSourceWithRef } from '../../../../__tests__/utils.js';
import { lintDocumentForTest } from './utils/lint-document-for-test.js';

describe('Oas3 component-name-unique', () => {
  describe('schema', () => {
    it('should report on multiple schemas with same name', async () => {
      const document = parseYamlToDocument(
        outdent`
          openapi: 3.0.0
          components:
            schemas:
              SomeSchema:
                type: object
              Test:
                type: object
                properties:
                  there:
                    $ref: '/test.yaml#/components/schemas/SomeSchema'
        `,
        '/foobar.yaml'
      );
      const additionalDocuments = [
        {
          absoluteRef: '/test.yaml',
          body: outdent`
          openapi: 3.0.0
          components:
            schemas:
              SomeSchema:
                type: object
        `,
        },
      ];

      const results = await lintDocumentForTest(
        { 'component-name-unique': 'error' },
        document,
        additionalDocuments
      );

      expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
        [
          {
            "location": [
              {
                "pointer": "#/components/schemas/SomeSchema",
                "reportOnKey": false,
                "source": "/foobar.yaml",
              },
            ],
            "message": "Component 'schemas/SomeSchema' is not unique. It is also defined at:
        - /test.yaml#/components/schemas/SomeSchema",
            "reference": "https://redocly.com/docs/cli/rules/oas/component-name-unique",
            "ruleId": "component-name-unique",
            "severity": "error",
            "suggest": [],
          },
          {
            "location": [
              {
                "pointer": "#/components/schemas/SomeSchema",
                "reportOnKey": false,
                "source": "/test.yaml",
              },
            ],
            "message": "Component 'schemas/SomeSchema' is not unique. It is also defined at:
        - /foobar.yaml#/components/schemas/SomeSchema",
            "reference": "https://redocly.com/docs/cli/rules/oas/component-name-unique",
            "ruleId": "component-name-unique",
            "severity": "error",
            "suggest": [],
          },
        ]
      `);
    });

    it('should report on multiple schemas with same name - filename', async () => {
      const document = parseYamlToDocument(
        outdent`
        openapi: 3.0.0
        components:
          schemas:
            SomeSchema:
              type: object
            Test:
              type: object
              properties:
                there:
                  $ref: '/SomeSchema.yaml'
      `,
        '/foobar.yaml'
      );
      const additionalDocuments = [
        {
          absoluteRef: '/SomeSchema.yaml',
          body: outdent`
          type: object
          properties:
            test:
              type: number
      `,
        },
      ];

      const results = await lintDocumentForTest(
        { 'component-name-unique': 'error' },
        document,
        additionalDocuments
      );

      expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
        [
          {
            "location": [
              {
                "pointer": "#/components/schemas/SomeSchema",
                "reportOnKey": false,
                "source": "/foobar.yaml",
              },
            ],
            "message": "Component 'schemas/SomeSchema' is not unique. It is also defined at:
        - /SomeSchema.yaml",
            "reference": "https://redocly.com/docs/cli/rules/oas/component-name-unique",
            "ruleId": "component-name-unique",
            "severity": "error",
            "suggest": [],
          },
          {
            "location": [
              {
                "pointer": "#/",
                "reportOnKey": false,
                "source": "/SomeSchema.yaml",
              },
            ],
            "message": "Component 'schemas/SomeSchema' is not unique. It is also defined at:
        - /foobar.yaml#/components/schemas/SomeSchema",
            "reference": "https://redocly.com/docs/cli/rules/oas/component-name-unique",
            "ruleId": "component-name-unique",
            "severity": "error",
            "suggest": [],
          },
        ]
      `);
    });

    it('should not report on multiple schemas with different names', async () => {
      const document = parseYamlToDocument(
        outdent`
          openapi: 3.0.0
          components:
            schemas:
              SomeSchema:
                type: object
              Test:
                type: object
                properties:
                  there:
                    $ref: '/test.yaml#/components/schemas/OtherSchema'
        `,
        '/foobar.yaml'
      );
      const additionalDocuments = [
        {
          absoluteRef: '/test.yaml',
          body: outdent`
          openapi: 3.0.0
          components:
            schemas:
              OtherSchema:
                type: object
        `,
        },
      ];

      const results = await lintDocumentForTest(
        { 'component-name-unique': 'error' },
        document,
        additionalDocuments
      );

      expect(replaceSourceWithRef(results)).toEqual([]);
    });
  });

  describe('parameter', () => {
    it('should report if multiple parameters have same component name', async () => {
      const document = parseYamlToDocument(
        outdent`
        openapi: 3.0.0
        paths:
          /test:
            get:
              parameters:
              - $ref: '#/components/parameters/ParameterOne'
              - $ref: '/test.yaml#/components/parameters/ParameterOne'
        components:
          parameters:
            ParameterOne:
              name: parameterOne
              in: query
              schema:
                type: integer
      `,
        '/foobar.yaml'
      );
      const additionalDocuments = [
        {
          absoluteRef: '/test.yaml',
          body: outdent`
        openapi: 3.0.0
        components:
          parameters:
            ParameterOne:
              name: oneParameter
              in: query
              schema:
                type: integer
        `,
        },
      ];

      const results = await lintDocumentForTest(
        { 'component-name-unique': 'error' },
        document,
        additionalDocuments
      );

      expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
        [
          {
            "location": [
              {
                "pointer": "#/components/parameters/ParameterOne",
                "reportOnKey": false,
                "source": "/test.yaml",
              },
            ],
            "message": "Component 'parameters/ParameterOne' is not unique. It is also defined at:
        - /foobar.yaml#/components/parameters/ParameterOne",
            "reference": "https://redocly.com/docs/cli/rules/oas/component-name-unique",
            "ruleId": "component-name-unique",
            "severity": "error",
            "suggest": [],
          },
          {
            "location": [
              {
                "pointer": "#/components/parameters/ParameterOne",
                "reportOnKey": false,
                "source": "/foobar.yaml",
              },
            ],
            "message": "Component 'parameters/ParameterOne' is not unique. It is also defined at:
        - /test.yaml#/components/parameters/ParameterOne",
            "reference": "https://redocly.com/docs/cli/rules/oas/component-name-unique",
            "ruleId": "component-name-unique",
            "severity": "error",
            "suggest": [],
          },
        ]
      `);
    });

    it('should report on multiple parameters with same component name - filename', async () => {
      const document = parseYamlToDocument(
        outdent`
        openapi: 3.0.0
        paths:
          /test:
            get:
              parameters:
              - $ref: '#/components/parameters/ParameterOne'
              - $ref: '/ParameterOne.yaml'
        components:
          parameters:
            ParameterOne:
              name: parameterOne
              in: query
              schema:
                type: integer
      `,
        '/foobar.yaml'
      );
      const additionalDocuments = [
        {
          absoluteRef: '/ParameterOne.yaml',
          body: outdent`
          name: oneParameter
          in: query
          schema:
            type: integer
        `,
        },
      ];

      const results = await lintDocumentForTest(
        { 'component-name-unique': 'error' },
        document,
        additionalDocuments
      );

      expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
        [
          {
            "location": [
              {
                "pointer": "#/",
                "reportOnKey": false,
                "source": "/ParameterOne.yaml",
              },
            ],
            "message": "Component 'parameters/ParameterOne' is not unique. It is also defined at:
        - /foobar.yaml#/components/parameters/ParameterOne",
            "reference": "https://redocly.com/docs/cli/rules/oas/component-name-unique",
            "ruleId": "component-name-unique",
            "severity": "error",
            "suggest": [],
          },
          {
            "location": [
              {
                "pointer": "#/components/parameters/ParameterOne",
                "reportOnKey": false,
                "source": "/foobar.yaml",
              },
            ],
            "message": "Component 'parameters/ParameterOne' is not unique. It is also defined at:
        - /ParameterOne.yaml",
            "reference": "https://redocly.com/docs/cli/rules/oas/component-name-unique",
            "ruleId": "component-name-unique",
            "severity": "error",
            "suggest": [],
          },
        ]
      `);
    });

    it('should not report on multiple parameters with different component names', async () => {
      const document = parseYamlToDocument(
        outdent`
        openapi: 3.0.0
        paths:
          /test:
            get:
              parameters:
              - $ref: '#/components/parameters/ParameterOne'
              - $ref: '/test.yaml#/components/parameters/OneParameter'
        components:
          parameters:
            ParameterOne:
              name: parameterOne
              in: query
              schema:
                type: integer
      `,
        '/foobar.yaml'
      );
      const additionalDocuments = [
        {
          absoluteRef: '/test.yaml',
          body: outdent`
        openapi: 3.0.0
        components:
          parameters:
            OneParameter:
              name: oneParameter
              in: query
              schema:
                type: integer
      `,
        },
      ];

      const results = await lintDocumentForTest(
        { 'component-name-unique': 'error' },
        document,
        additionalDocuments
      );

      expect(replaceSourceWithRef(results)).toEqual([]);
    });
  });

  describe('response', () => {
    it('should report if multiple responses have same component name', async () => {
      const document = parseYamlToDocument(
        outdent`
        openapi: 3.0.0
        paths:
          /test:
            get:
              responses:
                '200':
                  $ref: '#/components/responses/SuccessResponse'
          /test2:
            get:
              responses:
                '200':
                  $ref: '/test.yaml#/components/responses/SuccessResponse'
        components:
          responses:
            SuccessResponse:
              description: Successful response
              content:
                application/json:
                  schema:
                    type: string
      `,
        '/foobar.yaml'
      );
      const additionalDocuments = [
        {
          absoluteRef: '/test.yaml',
          body: outdent`
        openapi: 3.0.0
        components:
          responses:
            SuccessResponse:
              description: Successful response
              content:
                application/json:
                  schema:
                    type: string
        `,
        },
      ];

      const results = await lintDocumentForTest(
        { 'component-name-unique': 'error' },
        document,
        additionalDocuments
      );

      expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
        [
          {
            "location": [
              {
                "pointer": "#/components/responses/SuccessResponse",
                "reportOnKey": false,
                "source": "/test.yaml",
              },
            ],
            "message": "Component 'responses/SuccessResponse' is not unique. It is also defined at:
        - /foobar.yaml#/components/responses/SuccessResponse",
            "reference": "https://redocly.com/docs/cli/rules/oas/component-name-unique",
            "ruleId": "component-name-unique",
            "severity": "error",
            "suggest": [],
          },
          {
            "location": [
              {
                "pointer": "#/components/responses/SuccessResponse",
                "reportOnKey": false,
                "source": "/foobar.yaml",
              },
            ],
            "message": "Component 'responses/SuccessResponse' is not unique. It is also defined at:
        - /test.yaml#/components/responses/SuccessResponse",
            "reference": "https://redocly.com/docs/cli/rules/oas/component-name-unique",
            "ruleId": "component-name-unique",
            "severity": "error",
            "suggest": [],
          },
        ]
      `);
    });

    it('should report on multiple responses with same component name - filename', async () => {
      const document = parseYamlToDocument(
        outdent`
        openapi: 3.0.0
        paths:
          /test:
            get:
              responses:
                '200':
                  $ref: '#/components/responses/SuccessResponse'
          /test2:
            get:
              responses:
                '200':
                  $ref: '/SuccessResponse.yaml'
        components:
          responses:
            SuccessResponse:
              description: Successful response
              content:
                application/json:
                  schema:
                    type: string
      `,
        '/foobar.yaml'
      );
      const additionalDocuments = [
        {
          absoluteRef: '/SuccessResponse.yaml',
          body: outdent`
          description: Successful response
          content:
            application/json:
              schema:
                type: string
        `,
        },
      ];

      const results = await lintDocumentForTest(
        { 'component-name-unique': 'error' },
        document,
        additionalDocuments
      );

      expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
        [
          {
            "location": [
              {
                "pointer": "#/",
                "reportOnKey": false,
                "source": "/SuccessResponse.yaml",
              },
            ],
            "message": "Component 'responses/SuccessResponse' is not unique. It is also defined at:
        - /foobar.yaml#/components/responses/SuccessResponse",
            "reference": "https://redocly.com/docs/cli/rules/oas/component-name-unique",
            "ruleId": "component-name-unique",
            "severity": "error",
            "suggest": [],
          },
          {
            "location": [
              {
                "pointer": "#/components/responses/SuccessResponse",
                "reportOnKey": false,
                "source": "/foobar.yaml",
              },
            ],
            "message": "Component 'responses/SuccessResponse' is not unique. It is also defined at:
        - /SuccessResponse.yaml",
            "reference": "https://redocly.com/docs/cli/rules/oas/component-name-unique",
            "ruleId": "component-name-unique",
            "severity": "error",
            "suggest": [],
          },
        ]
      `);
    });

    it('should not report on multiple responses with different component names', async () => {
      const document = parseYamlToDocument(
        outdent`
        openapi: 3.0.0
        paths:
          /test:
            get:
              responses:
                '200':
                  $ref: '#/components/responses/TestSuccessResponse'
          /test2:
            get:
              responses:
                '200':
                  $ref: '/test.yaml#/components/responses/Test2SuccessResponse'
        components:
          responses:
            TestSuccessResponse:
              description: Successful response
              content:
                application/json:
                  schema:
                    type: string
      `,
        '/foobar.yaml'
      );
      const additionalDocuments = [
        {
          absoluteRef: '/test.yaml',
          body: outdent`
        openapi: 3.0.0
        components:
          responses:
            Test2SuccessResponse:
              description: Successful response
              content:
                application/json:
                  schema:
                    type: string
      `,
        },
      ];

      const results = await lintDocumentForTest(
        { 'component-name-unique': 'error' },
        document,
        additionalDocuments
      );

      expect(replaceSourceWithRef(results)).toEqual([]);
    });
  });

  describe('request-body', () => {
    it('should report if multiple request bodies have same component name', async () => {
      const document = parseYamlToDocument(
        outdent`
        openapi: 3.0.0
        paths:
          /test:
            post:
              requestBody:
                $ref: '#/components/requestBodies/MyRequestBody'
          /test2:
            post:
              requestBody:
                $ref: '/test.yaml#/components/requestBodies/MyRequestBody'
        components:
          requestBodies:
            MyRequestBody:
              required: true
              content:
                application/json:
                  schema:
                    type: string
      `,
        '/foobar.yaml'
      );
      const additionalDocuments = [
        {
          absoluteRef: '/test.yaml',
          body: outdent`
        components:
          requestBodies:
            MyRequestBody:
              required: true
              content:
                application/json:
                  schema:
                    type: string
        `,
        },
      ];

      const results = await lintDocumentForTest(
        { 'component-name-unique': 'error' },
        document,
        additionalDocuments
      );

      expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
        [
          {
            "location": [
              {
                "pointer": "#/components/requestBodies/MyRequestBody",
                "reportOnKey": false,
                "source": "/test.yaml",
              },
            ],
            "message": "Component 'requestBodies/MyRequestBody' is not unique. It is also defined at:
        - /foobar.yaml#/components/requestBodies/MyRequestBody",
            "reference": "https://redocly.com/docs/cli/rules/oas/component-name-unique",
            "ruleId": "component-name-unique",
            "severity": "error",
            "suggest": [],
          },
          {
            "location": [
              {
                "pointer": "#/components/requestBodies/MyRequestBody",
                "reportOnKey": false,
                "source": "/foobar.yaml",
              },
            ],
            "message": "Component 'requestBodies/MyRequestBody' is not unique. It is also defined at:
        - /test.yaml#/components/requestBodies/MyRequestBody",
            "reference": "https://redocly.com/docs/cli/rules/oas/component-name-unique",
            "ruleId": "component-name-unique",
            "severity": "error",
            "suggest": [],
          },
        ]
      `);
    });

    it('should report on multiple responses with same component name - filename', async () => {
      const document = parseYamlToDocument(
        outdent`
        openapi: 3.0.0
        paths:
          /test:
            post:
              requestBody:
                $ref: '#/components/requestBodies/MyRequestBody'
          /test2:
            post:
              requestBody:
                $ref: '/MyRequestBody.yaml'
        components:
          requestBodies:
            MyRequestBody:
              required: true
              content:
                application/json:
                  schema:
                    type: string
      `,
        '/foobar.yaml'
      );
      const additionalDocuments = [
        {
          absoluteRef: '/MyRequestBody.yaml',
          body: outdent`
          components:
            requestBodies:
              MyRequestBody:
                required: true
                content:
                  application/json:
                    schema:
                      type: string
        `,
        },
      ];

      const results = await lintDocumentForTest(
        { 'component-name-unique': 'error' },
        document,
        additionalDocuments
      );

      expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
        [
          {
            "location": [
              {
                "pointer": "#/",
                "reportOnKey": false,
                "source": "/MyRequestBody.yaml",
              },
            ],
            "message": "Component 'requestBodies/MyRequestBody' is not unique. It is also defined at:
        - /foobar.yaml#/components/requestBodies/MyRequestBody",
            "reference": "https://redocly.com/docs/cli/rules/oas/component-name-unique",
            "ruleId": "component-name-unique",
            "severity": "error",
            "suggest": [],
          },
          {
            "location": [
              {
                "pointer": "#/components/requestBodies/MyRequestBody",
                "reportOnKey": false,
                "source": "/foobar.yaml",
              },
            ],
            "message": "Component 'requestBodies/MyRequestBody' is not unique. It is also defined at:
        - /MyRequestBody.yaml",
            "reference": "https://redocly.com/docs/cli/rules/oas/component-name-unique",
            "ruleId": "component-name-unique",
            "severity": "error",
            "suggest": [],
          },
        ]
      `);
    });

    it('should not report on multiple responses with different component names', async () => {
      const document = parseYamlToDocument(
        outdent`
        openapi: 3.0.0
        paths:
          /test:
            post:
              requestBody:
                $ref: '#/components/requestBodies/TestRequestBody'
          /test2:
            post:
              requestBody:
                $ref: '/test.yaml#/components/requestBodies/Test2RequestBody'
        components:
          requestBodies:
            TestRequestBody:
              required: true
              content:
                application/json:
                  schema:
                    type: string
      `,
        '/foobar.yaml'
      );
      const additionalDocuments = [
        {
          absoluteRef: '/test.yaml',
          body: outdent`
        components:
          requestBodies:
            Test2RequestBody:
              required: true
              content:
                application/json:
                  schema:
                    type: string
      `,
        },
      ];

      const results = await lintDocumentForTest(
        { 'component-name-unique': 'error' },
        document,
        additionalDocuments
      );

      expect(replaceSourceWithRef(results)).toEqual([]);
    });
  });

  describe('different severities', () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.0.0
        paths:
          /test:
            post:
              requestBody:
                $ref: '#/components/requestBodies/MyRequestBody'
          /test2:
            post:
              requestBody:
                $ref: '/test.yaml#/components/requestBodies/MyRequestBody'
        components:
          schemas:
            SomeSchema:
              type: object
            Test:
              type: object
              properties:
                there:
                  $ref: '/test.yaml#/components/schemas/SomeSchema'
          requestBodies:
            MyRequestBody:
              required: true
              content:
                application/json:
                  schema:
                    type: string
      `,
      '/foobar.yaml'
    );
    const additionalDocuments = [
      {
        absoluteRef: '/test.yaml',
        body: outdent`
        components:
          schemas:
            SomeSchema:
              type: object
          requestBodies:
            MyRequestBody:
              required: true
              content:
                application/json:
                  schema:
                    type: string
        `,
      },
    ];

    it('should report both schema and request body', async () => {
      const results = await lintDocumentForTest(
        { 'component-name-unique': 'error' },
        document,
        additionalDocuments
      );

      expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
        [
          {
            "location": [
              {
                "pointer": "#/components/requestBodies/MyRequestBody",
                "reportOnKey": false,
                "source": "/test.yaml",
              },
            ],
            "message": "Component 'requestBodies/MyRequestBody' is not unique. It is also defined at:
        - /foobar.yaml#/components/requestBodies/MyRequestBody",
            "reference": "https://redocly.com/docs/cli/rules/oas/component-name-unique",
            "ruleId": "component-name-unique",
            "severity": "error",
            "suggest": [],
          },
          {
            "location": [
              {
                "pointer": "#/components/requestBodies/MyRequestBody",
                "reportOnKey": false,
                "source": "/foobar.yaml",
              },
            ],
            "message": "Component 'requestBodies/MyRequestBody' is not unique. It is also defined at:
        - /test.yaml#/components/requestBodies/MyRequestBody",
            "reference": "https://redocly.com/docs/cli/rules/oas/component-name-unique",
            "ruleId": "component-name-unique",
            "severity": "error",
            "suggest": [],
          },
          {
            "location": [
              {
                "pointer": "#/components/schemas/SomeSchema",
                "reportOnKey": false,
                "source": "/foobar.yaml",
              },
            ],
            "message": "Component 'schemas/SomeSchema' is not unique. It is also defined at:
        - /test.yaml#/components/schemas/SomeSchema",
            "reference": "https://redocly.com/docs/cli/rules/oas/component-name-unique",
            "ruleId": "component-name-unique",
            "severity": "error",
            "suggest": [],
          },
          {
            "location": [
              {
                "pointer": "#/components/schemas/SomeSchema",
                "reportOnKey": false,
                "source": "/test.yaml",
              },
            ],
            "message": "Component 'schemas/SomeSchema' is not unique. It is also defined at:
        - /foobar.yaml#/components/schemas/SomeSchema",
            "reference": "https://redocly.com/docs/cli/rules/oas/component-name-unique",
            "ruleId": "component-name-unique",
            "severity": "error",
            "suggest": [],
          },
        ]
      `);
    });

    it('should not report if severity is off for specific component type', async () => {
      const results = await lintDocumentForTest(
        { 'component-name-unique': { severity: 'error', schemas: 'off' } },
        document,
        additionalDocuments
      );

      expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
        [
          {
            "location": [
              {
                "pointer": "#/components/requestBodies/MyRequestBody",
                "reportOnKey": false,
                "source": "/test.yaml",
              },
            ],
            "message": "Component 'requestBodies/MyRequestBody' is not unique. It is also defined at:
        - /foobar.yaml#/components/requestBodies/MyRequestBody",
            "reference": "https://redocly.com/docs/cli/rules/oas/component-name-unique",
            "ruleId": "component-name-unique",
            "severity": "error",
            "suggest": [],
          },
          {
            "location": [
              {
                "pointer": "#/components/requestBodies/MyRequestBody",
                "reportOnKey": false,
                "source": "/foobar.yaml",
              },
            ],
            "message": "Component 'requestBodies/MyRequestBody' is not unique. It is also defined at:
        - /test.yaml#/components/requestBodies/MyRequestBody",
            "reference": "https://redocly.com/docs/cli/rules/oas/component-name-unique",
            "ruleId": "component-name-unique",
            "severity": "error",
            "suggest": [],
          },
        ]
      `);
    });
  });

  describe('strategy: title', () => {
    it('should not report on same filenames with different titles', async () => {
      const document = parseYamlToDocument(
        outdent`
          openapi: 3.0.0
          components:
            schemas:
              Test:
                type: object
                properties:
                  model:
                    $ref: '/a/Order.yaml'
                  request:
                    $ref: '/b/Order.yaml'
        `,
        '/foobar.yaml'
      );
      const additionalDocuments = [
        {
          absoluteRef: '/a/Order.yaml',
          body: outdent`
            title: Order model
            type: object
          `,
        },
        {
          absoluteRef: '/b/Order.yaml',
          body: outdent`
            title: Order request
            type: object
          `,
        },
      ];

      const results = await lintDocumentForTest(
        { 'component-name-unique': { severity: 'error', strategy: 'title' } },
        document,
        additionalDocuments
      );

      expect(replaceSourceWithRef(results)).toEqual([]);
    });

    it('should report on different filenames with the same title', async () => {
      const document = parseYamlToDocument(
        outdent`
          openapi: 3.0.0
          components:
            schemas:
              Test:
                type: object
                properties:
                  user:
                    $ref: '/a/User.yaml'
                  account:
                    $ref: '/b/Account.yaml'
        `,
        '/foobar.yaml'
      );
      const additionalDocuments = [
        {
          absoluteRef: '/a/User.yaml',
          body: outdent`
            title: User account
            type: object
          `,
        },
        {
          absoluteRef: '/b/Account.yaml',
          body: outdent`
            title: User account
            type: object
          `,
        },
      ];

      const results = await lintDocumentForTest(
        { 'component-name-unique': { severity: 'error', strategy: 'title' } },
        document,
        additionalDocuments
      );

      expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
        [
          {
            "location": [
              {
                "pointer": "#/title",
                "reportOnKey": false,
                "source": "/a/User.yaml",
              },
            ],
            "message": "Component 'schemas/UserAccount' is not unique. It is also defined at:
        - /b/Account.yaml",
            "reference": "https://redocly.com/docs/cli/rules/oas/component-name-unique",
            "ruleId": "component-name-unique",
            "severity": "error",
            "suggest": [],
          },
          {
            "location": [
              {
                "pointer": "#/title",
                "reportOnKey": false,
                "source": "/b/Account.yaml",
              },
            ],
            "message": "Component 'schemas/UserAccount' is not unique. It is also defined at:
        - /a/User.yaml",
            "reference": "https://redocly.com/docs/cli/rules/oas/component-name-unique",
            "ruleId": "component-name-unique",
            "severity": "error",
            "suggest": [],
          },
        ]
      `);
    });

    it('should not report a root schema whose title matches its own component name', async () => {
      const rootBody = outdent`
        openapi: 3.0.0
        paths:
          /things:
            get:
              responses:
                '200':
                  description: ok
                  content:
                    application/json:
                      schema:
                        $ref: '/Other.yaml'
        components:
          schemas:
            BarThing:
              title: Bar thing
              type: object
      `;
      const document = parseYamlToDocument(rootBody, '/foobar.yaml');
      const additionalDocuments = [
        { absoluteRef: '/foobar.yaml', body: rootBody },
        {
          absoluteRef: '/Other.yaml',
          body: outdent`
            title: Other thing
            type: object
            properties:
              inner:
                $ref: '/foobar.yaml#/components/schemas/BarThing'
          `,
        },
      ];

      const results = await lintDocumentForTest(
        { 'component-name-unique': { severity: 'error', strategy: 'title' } },
        document,
        additionalDocuments
      );

      expect(replaceSourceWithRef(results)).toEqual([]);
    });

    it('should not report a component key that refers to a titled schema in another file', async () => {
      const document = parseYamlToDocument(
        outdent`
          openapi: 3.0.0
          components:
            schemas:
              Order:
                type: object
              OrderRef:
                $ref: '/Order.yaml'
        `,
        '/foobar.yaml'
      );
      const additionalDocuments = [
        {
          absoluteRef: '/Order.yaml',
          body: outdent`
            title: Order model
            type: object
          `,
        },
      ];

      const results = await lintDocumentForTest(
        { 'component-name-unique': { severity: 'error', strategy: 'title' } },
        document,
        additionalDocuments
      );

      expect(replaceSourceWithRef(results)).toEqual([]);
    });

    it('should use the title of a composed $ref, not the one it resolves to', async () => {
      const document = parseYamlToDocument(
        outdent`
          openapi: 3.0.0
          paths:
            /a:
              get:
                responses:
                  '200':
                    description: ok
                    content:
                      application/json:
                        schema:
                          $ref: '/Mid.yaml'
            /b:
              get:
                responses:
                  '200':
                    description: ok
                    content:
                      application/json:
                        schema:
                          $ref: '/Other2.yaml'
        `,
        '/foobar.yaml'
      );
      const additionalDocuments = [
        {
          absoluteRef: '/Mid.yaml',
          body: outdent`
            $ref: '/Final.yaml'
            title: Mid title
          `,
        },
        {
          absoluteRef: '/Final.yaml',
          body: outdent`
            title: Final title
            type: object
          `,
        },
        {
          absoluteRef: '/Other2.yaml',
          body: outdent`
            title: Mid title
            type: object
          `,
        },
      ];

      const results = await lintDocumentForTest(
        { 'component-name-unique': { severity: 'error', strategy: 'title' } },
        document,
        additionalDocuments
      );

      expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
        [
          {
            "location": [
              {
                "pointer": "#/title",
                "reportOnKey": false,
                "source": "/Mid.yaml",
              },
            ],
            "message": "Component 'schemas/MidTitle' is not unique. It is also defined at:
        - /Other2.yaml",
            "reference": "https://redocly.com/docs/cli/rules/oas/component-name-unique",
            "ruleId": "component-name-unique",
            "severity": "error",
            "suggest": [],
          },
          {
            "location": [
              {
                "pointer": "#/title",
                "reportOnKey": false,
                "source": "/Other2.yaml",
              },
            ],
            "message": "Component 'schemas/MidTitle' is not unique. It is also defined at:
        - /Mid.yaml",
            "reference": "https://redocly.com/docs/cli/rules/oas/component-name-unique",
            "ruleId": "component-name-unique",
            "severity": "error",
            "suggest": [],
          },
        ]
      `);
    });

    it('should report a root schema that another file refers to by title', async () => {
      const rootBody = outdent`
        openapi: 3.0.0
        paths:
          /things:
            get:
              responses:
                '200':
                  description: ok
                  content:
                    application/json:
                      schema:
                        $ref: '/Other.yaml'
        components:
          schemas:
            Foo:
              title: Bar thing
              type: object
      `;
      const document = parseYamlToDocument(rootBody, '/foobar.yaml');
      const additionalDocuments = [
        { absoluteRef: '/foobar.yaml', body: rootBody },
        {
          absoluteRef: '/Other.yaml',
          body: outdent`
            title: Bar thing
            type: object
            properties:
              inner:
                $ref: '/foobar.yaml#/components/schemas/Foo'
          `,
        },
      ];

      const results = await lintDocumentForTest(
        { 'component-name-unique': { severity: 'error', strategy: 'title' } },
        document,
        additionalDocuments
      );

      expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
        [
          {
            "location": [
              {
                "pointer": "#/components/schemas/Foo/title",
                "reportOnKey": false,
                "source": "/foobar.yaml",
              },
            ],
            "message": "Component 'schemas/BarThing' is not unique. It is also defined at:
        - /Other.yaml",
            "reference": "https://redocly.com/docs/cli/rules/oas/component-name-unique",
            "ruleId": "component-name-unique",
            "severity": "error",
            "suggest": [],
          },
          {
            "location": [
              {
                "pointer": "#/title",
                "reportOnKey": false,
                "source": "/Other.yaml",
              },
            ],
            "message": "Component 'schemas/BarThing' is not unique. It is also defined at:
        - /foobar.yaml#/components/schemas/Foo",
            "reference": "https://redocly.com/docs/cli/rules/oas/component-name-unique",
            "ruleId": "component-name-unique",
            "severity": "error",
            "suggest": [],
          },
        ]
      `);
    });

    it('should not report schemas that only the root document refers to', async () => {
      const document = parseYamlToDocument(
        outdent`
          openapi: 3.0.0
          paths:
            /orders:
              get:
                responses:
                  '200':
                    description: ok
                    content:
                      application/json:
                        schema:
                          $ref: '#/components/schemas/Order'
          components:
            schemas:
              Order:
                title: Order model
                type: object
              OrderModel:
                title: Something else
                type: object
        `,
        '/foobar.yaml'
      );

      const results = await lintDocumentForTest(
        { 'component-name-unique': { severity: 'error', strategy: 'title' } },
        document,
        []
      );

      expect(replaceSourceWithRef(results)).toEqual([]);
    });

    it('should use the component key of a re-exported schema', async () => {
      const document = parseYamlToDocument(
        outdent`
          openapi: 3.1.0
          paths:
            /a:
              get:
                responses:
                  '200':
                    description: ok
                    content:
                      application/json:
                        schema:
                          $ref: '#/components/schemas/ProblemAlias'
            /b:
              get:
                responses:
                  '200':
                    description: ok
                    content:
                      application/json:
                        schema:
                          $ref: '/Other.yaml'
          components:
            schemas:
              ProblemAlias:
                $ref: '/BaseProblem.yaml'
                title: Problem alias
        `,
        '/foobar.yaml'
      );
      const additionalDocuments = [
        {
          absoluteRef: '/BaseProblem.yaml',
          body: outdent`
            title: Base problem
            type: object
          `,
        },
        {
          absoluteRef: '/Other.yaml',
          body: outdent`
            title: Problem alias
            type: object
          `,
        },
      ];

      const results = await lintDocumentForTest(
        { 'component-name-unique': { severity: 'error', strategy: 'title' } },
        document,
        additionalDocuments
      );

      expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
        [
          {
            "location": [
              {
                "pointer": "#/title",
                "reportOnKey": false,
                "source": "/Other.yaml",
              },
            ],
            "message": "Component 'schemas/ProblemAlias' is not unique. It is also defined at:
        - /foobar.yaml#/components/schemas/ProblemAlias",
            "reference": "https://redocly.com/docs/cli/rules/oas/component-name-unique",
            "ruleId": "component-name-unique",
            "severity": "error",
            "suggest": [],
          },
          {
            "location": [
              {
                "pointer": "#/components/schemas/ProblemAlias",
                "reportOnKey": false,
                "source": "/foobar.yaml",
              },
            ],
            "message": "Component 'schemas/ProblemAlias' is not unique. It is also defined at:
        - /Other.yaml",
            "reference": "https://redocly.com/docs/cli/rules/oas/component-name-unique",
            "ruleId": "component-name-unique",
            "severity": "error",
            "suggest": [],
          },
        ]
      `);
    });

    it('should sanitize unsupported characters in a title', async () => {
      const document = parseYamlToDocument(
        outdent`
          openapi: 3.0.0
          components:
            schemas:
              Test:
                type: object
                properties:
                  slash:
                    $ref: '/Slash.yaml'
                  dash:
                    $ref: '/Dash.yaml'
        `,
        '/foobar.yaml'
      );
      const additionalDocuments = [
        {
          absoluteRef: '/Slash.yaml',
          body: outdent`
            title: Order/model
            type: object
          `,
        },
        {
          absoluteRef: '/Dash.yaml',
          body: outdent`
            title: Order-model
            type: object
          `,
        },
      ];

      const results = await lintDocumentForTest(
        { 'component-name-unique': { severity: 'error', strategy: 'title' } },
        document,
        additionalDocuments
      );

      expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
        [
          {
            "location": [
              {
                "pointer": "#/title",
                "reportOnKey": false,
                "source": "/Slash.yaml",
              },
            ],
            "message": "Component 'schemas/Order-model' is not unique. It is also defined at:
        - /Dash.yaml",
            "reference": "https://redocly.com/docs/cli/rules/oas/component-name-unique",
            "ruleId": "component-name-unique",
            "severity": "error",
            "suggest": [],
          },
          {
            "location": [
              {
                "pointer": "#/title",
                "reportOnKey": false,
                "source": "/Dash.yaml",
              },
            ],
            "message": "Component 'schemas/Order-model' is not unique. It is also defined at:
        - /Slash.yaml",
            "reference": "https://redocly.com/docs/cli/rules/oas/component-name-unique",
            "ruleId": "component-name-unique",
            "severity": "error",
            "suggest": [],
          },
        ]
      `);
    });

    it('should leave non-schema components untouched', async () => {
      const document = parseYamlToDocument(
        outdent`
          openapi: 3.0.0
          paths:
            /test:
              get:
                parameters:
                  - $ref: '#/components/parameters/ParameterOne'
                  - $ref: '/ParameterOne.yaml'
          components:
            parameters:
              ParameterOne:
                name: parameterOne
                in: query
                schema:
                  type: integer
        `,
        '/foobar.yaml'
      );
      const additionalDocuments = [
        {
          absoluteRef: '/ParameterOne.yaml',
          body: outdent`
            title: One parameter
            name: oneParameter
            in: query
            schema:
              type: integer
          `,
        },
      ];

      const results = await lintDocumentForTest(
        { 'component-name-unique': { severity: 'error', strategy: 'title' } },
        document,
        additionalDocuments
      );

      expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
        [
          {
            "location": [
              {
                "pointer": "#/",
                "reportOnKey": false,
                "source": "/ParameterOne.yaml",
              },
            ],
            "message": "Component 'parameters/ParameterOne' is not unique. It is also defined at:
        - /foobar.yaml#/components/parameters/ParameterOne",
            "reference": "https://redocly.com/docs/cli/rules/oas/component-name-unique",
            "ruleId": "component-name-unique",
            "severity": "error",
            "suggest": [],
          },
          {
            "location": [
              {
                "pointer": "#/components/parameters/ParameterOne",
                "reportOnKey": false,
                "source": "/foobar.yaml",
              },
            ],
            "message": "Component 'parameters/ParameterOne' is not unique. It is also defined at:
        - /ParameterOne.yaml",
            "reference": "https://redocly.com/docs/cli/rules/oas/component-name-unique",
            "ruleId": "component-name-unique",
            "severity": "error",
            "suggest": [],
          },
        ]
      `);
    });

    it('should report a referenced schema without a title', async () => {
      const document = parseYamlToDocument(
        outdent`
          openapi: 3.0.0
          paths:
            /carts:
              get:
                responses:
                  '200':
                    description: ok
                    content:
                      application/json:
                        schema:
                          $ref: '/Cart.yaml'
        `,
        '/foobar.yaml'
      );
      const additionalDocuments = [
        {
          absoluteRef: '/Cart.yaml',
          body: outdent`
            type: object
            properties:
              total:
                type: number
          `,
        },
      ];

      const results = await lintDocumentForTest(
        { 'component-name-unique': { severity: 'error', strategy: 'title' } },
        document,
        additionalDocuments
      );

      expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
        [
          {
            "location": [
              {
                "pointer": "#/",
                "reportOnKey": false,
                "source": "/Cart.yaml",
              },
            ],
            "message": "Schema must define a \`title\` when using \`strategy: title\`. Bundling fails without it.",
            "reference": "https://redocly.com/docs/cli/rules/oas/component-name-unique",
            "ruleId": "component-name-unique",
            "severity": "error",
            "suggest": [],
          },
        ]
      `);
    });

    it('should use the schemas severity for a missing title report', async () => {
      const document = parseYamlToDocument(
        outdent`
          openapi: 3.0.0
          paths:
            /carts:
              get:
                responses:
                  '200':
                    description: ok
                    content:
                      application/json:
                        schema:
                          $ref: '/Cart.yaml'
        `,
        '/foobar.yaml'
      );
      const additionalDocuments = [
        {
          absoluteRef: '/Cart.yaml',
          body: outdent`
            type: object
            properties:
              total:
                type: number
          `,
        },
      ];

      const results = await lintDocumentForTest(
        { 'component-name-unique': { severity: 'error', schemas: 'warn', strategy: 'title' } },
        document,
        additionalDocuments
      );

      expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
        [
          {
            "forceSeverity": "warn",
            "location": [
              {
                "pointer": "#/",
                "reportOnKey": false,
                "source": "/Cart.yaml",
              },
            ],
            "message": "Schema must define a \`title\` when using \`strategy: title\`. Bundling fails without it.",
            "reference": "https://redocly.com/docs/cli/rules/oas/component-name-unique",
            "ruleId": "component-name-unique",
            "severity": "warn",
            "suggest": [],
          },
        ]
      `);
    });

    it('should fall back to the filename when a schema has no title', async () => {
      const document = parseYamlToDocument(
        outdent`
          openapi: 3.0.0
          components:
            schemas:
              Order:
                type: object
              Test:
                type: object
                properties:
                  order:
                    $ref: '/a/Order.yaml'
        `,
        '/foobar.yaml'
      );
      const additionalDocuments = [
        {
          absoluteRef: '/a/Order.yaml',
          body: outdent`
            type: object
          `,
        },
      ];

      const results = await lintDocumentForTest(
        { 'component-name-unique': { severity: 'error', strategy: 'title' } },
        document,
        additionalDocuments
      );

      expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
        [
          {
            "location": [
              {
                "pointer": "#/components/schemas/Order",
                "reportOnKey": false,
                "source": "/foobar.yaml",
              },
            ],
            "message": "Component 'schemas/Order' is not unique. It is also defined at:
        - /a/Order.yaml",
            "reference": "https://redocly.com/docs/cli/rules/oas/component-name-unique",
            "ruleId": "component-name-unique",
            "severity": "error",
            "suggest": [],
          },
          {
            "location": [
              {
                "pointer": "#/",
                "reportOnKey": false,
                "source": "/a/Order.yaml",
              },
            ],
            "message": "Component 'schemas/Order' is not unique. It is also defined at:
        - /foobar.yaml#/components/schemas/Order",
            "reference": "https://redocly.com/docs/cli/rules/oas/component-name-unique",
            "ruleId": "component-name-unique",
            "severity": "error",
            "suggest": [],
          },
          {
            "location": [
              {
                "pointer": "#/",
                "reportOnKey": false,
                "source": "/a/Order.yaml",
              },
            ],
            "message": "Schema must define a \`title\` when using \`strategy: title\`. Bundling fails without it.",
            "reference": "https://redocly.com/docs/cli/rules/oas/component-name-unique",
            "ruleId": "component-name-unique",
            "severity": "error",
            "suggest": [],
          },
        ]
      `);
    });
  });

  describe('ignoreCase and ignoreSeparators', () => {
    it('should report names that differ only in separators by default', async () => {
      const document = parseYamlToDocument(
        outdent`
          openapi: 3.1.0
          info:
            title: Redocly Cafe
            version: 1.0.0
          paths: {}
          components:
            schemas:
              menu-item:
                type: object
              menu_item:
                type: object
              menu.item:
                type: object
              MenuItem:
                type: object
        `,
        '/foobar.yaml'
      );

      const results = await lintDocumentForTest({ 'component-name-unique': 'error' }, document, []);

      expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
        [
          {
            "location": [
              {
                "pointer": "#/components/schemas/menu-item",
                "reportOnKey": false,
                "source": "/foobar.yaml",
              },
            ],
            "message": "Component 'schemas/menu-item' is not unique. It is also defined at:
        - /foobar.yaml#/components/schemas/menu_item
        - /foobar.yaml#/components/schemas/menu.item",
            "reference": "https://redocly.com/docs/cli/rules/oas/component-name-unique",
            "ruleId": "component-name-unique",
            "severity": "error",
            "suggest": [],
          },
          {
            "location": [
              {
                "pointer": "#/components/schemas/menu_item",
                "reportOnKey": false,
                "source": "/foobar.yaml",
              },
            ],
            "message": "Component 'schemas/menu_item' is not unique. It is also defined at:
        - /foobar.yaml#/components/schemas/menu-item
        - /foobar.yaml#/components/schemas/menu.item",
            "reference": "https://redocly.com/docs/cli/rules/oas/component-name-unique",
            "ruleId": "component-name-unique",
            "severity": "error",
            "suggest": [],
          },
          {
            "location": [
              {
                "pointer": "#/components/schemas/menu.item",
                "reportOnKey": false,
                "source": "/foobar.yaml",
              },
            ],
            "message": "Component 'schemas/menu.item' is not unique. It is also defined at:
        - /foobar.yaml#/components/schemas/menu-item
        - /foobar.yaml#/components/schemas/menu_item",
            "reference": "https://redocly.com/docs/cli/rules/oas/component-name-unique",
            "ruleId": "component-name-unique",
            "severity": "error",
            "suggest": [],
          },
        ]
      `);
    });

    it('should report names in different files that differ only in letter case with ignoreCase', async () => {
      const document = parseYamlToDocument(
        outdent`
          openapi: 3.1.0
          info:
            title: Redocly Cafe
            version: 1.0.0
          paths: {}
          components:
            schemas:
              Order:
                type: object
                properties:
                  item:
                    $ref: '/MenuItem.yaml'
                  sameItem:
                    $ref: '/menuitem.yaml'
        `,
        '/foobar.yaml'
      );
      const additionalDocuments = [
        {
          absoluteRef: '/MenuItem.yaml',
          body: outdent`
            type: object
          `,
        },
        {
          absoluteRef: '/menuitem.yaml',
          body: outdent`
            type: object
          `,
        },
      ];

      const results = await lintDocumentForTest(
        { 'component-name-unique': { severity: 'error', ignoreCase: true } },
        document,
        additionalDocuments
      );

      expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
        [
          {
            "location": [
              {
                "pointer": "#/",
                "reportOnKey": false,
                "source": "/MenuItem.yaml",
              },
            ],
            "message": "Component 'schemas/MenuItem' is not unique. It is also defined at:
        - /menuitem.yaml",
            "reference": "https://redocly.com/docs/cli/rules/oas/component-name-unique",
            "ruleId": "component-name-unique",
            "severity": "error",
            "suggest": [],
          },
          {
            "location": [
              {
                "pointer": "#/",
                "reportOnKey": false,
                "source": "/menuitem.yaml",
              },
            ],
            "message": "Component 'schemas/menuitem' is not unique. It is also defined at:
        - /MenuItem.yaml",
            "reference": "https://redocly.com/docs/cli/rules/oas/component-name-unique",
            "ruleId": "component-name-unique",
            "severity": "error",
            "suggest": [],
          },
        ]
      `);
    });

    it('should compare names exactly with an empty ignoreSeparators list', async () => {
      const document = parseYamlToDocument(
        outdent`
          openapi: 3.1.0
          info:
            title: Redocly Cafe
            version: 1.0.0
          paths: {}
          components:
            schemas:
              menu-item:
                type: object
              menu_item:
                type: object
        `,
        '/foobar.yaml'
      );

      const results = await lintDocumentForTest(
        { 'component-name-unique': { severity: 'error', ignoreSeparators: [] } },
        document,
        []
      );

      expect(results).toEqual([]);
    });

    it('should compare names exactly when ignoreSeparators is not a string or a list', async () => {
      const document = parseYamlToDocument(
        outdent`
          openapi: 3.1.0
          info:
            title: Redocly Cafe
            version: 1.0.0
          paths: {}
          components:
            schemas:
              MenuItem:
                type: object
              MenuItems:
                type: array
                items:
                  $ref: '#/components/schemas/MenuItem'
        `,
        '/foobar.yaml'
      );

      const results = await lintDocumentForTest(
        { 'component-name-unique': { severity: 'error', ignoreSeparators: false } },
        document,
        []
      );

      expect(results).toEqual([]);
    });

    it('should accept a single separator as a string', async () => {
      const document = parseYamlToDocument(
        outdent`
          openapi: 3.1.0
          info:
            title: Redocly Cafe
            version: 1.0.0
          paths: {}
          components:
            schemas:
              menu-item:
                type: object
              menuitem:
                type: object
              menu_item:
                type: object
        `,
        '/foobar.yaml'
      );

      const results = await lintDocumentForTest(
        { 'component-name-unique': { severity: 'error', ignoreSeparators: '-' } },
        document,
        []
      );

      expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
        [
          {
            "location": [
              {
                "pointer": "#/components/schemas/menu-item",
                "reportOnKey": false,
                "source": "/foobar.yaml",
              },
            ],
            "message": "Component 'schemas/menu-item' is not unique. It is also defined at:
        - /foobar.yaml#/components/schemas/menuitem",
            "reference": "https://redocly.com/docs/cli/rules/oas/component-name-unique",
            "ruleId": "component-name-unique",
            "severity": "error",
            "suggest": [],
          },
          {
            "location": [
              {
                "pointer": "#/components/schemas/menuitem",
                "reportOnKey": false,
                "source": "/foobar.yaml",
              },
            ],
            "message": "Component 'schemas/menuitem' is not unique. It is also defined at:
        - /foobar.yaml#/components/schemas/menu-item",
            "reference": "https://redocly.com/docs/cli/rules/oas/component-name-unique",
            "ruleId": "component-name-unique",
            "severity": "error",
            "suggest": [],
          },
        ]
      `);
    });
  });

  describe('$defs', () => {
    it('should not report a $defs schema of the root document', async () => {
      const document = parseYamlToDocument(
        outdent`
          openapi: 3.1.0
          info:
            title: Redocly Cafe
            version: 1.0.0
          paths: {}
          components:
            schemas:
              Price:
                type: number
              Currency:
                type: string
              MenuItem:
                type: object
                properties:
                  price:
                    $ref: '#/components/schemas/MenuItem/$defs/Price'
                $defs:
                  Price:
                    type: integer
                  Currency:
                    type: string
        `,
        '/foobar.yaml'
      );

      const results = await lintDocumentForTest({ 'component-name-unique': 'error' }, document, []);

      expect(results).toEqual([]);
    });

    it('should not report references inside the root document', async () => {
      const document = parseYamlToDocument(
        outdent`
          openapi: 3.1.0
          info:
            title: Redocly Cafe
            version: 1.0.0
          paths: {}
          components:
            schemas:
              Price:
                type: number
              menu_item:
                type: object
              MenuItem:
                type: object
                properties:
                  price:
                    $ref: '#/components/schemas/MenuItem/$defs/Price'
                    description: Price of the menu item.
                  discountedPrice:
                    $ref: '#/components/schemas/MenuItem/properties/price'
                  menu-item:
                    type: string
                  sameItem:
                    $ref: '#/components/schemas/MenuItem/properties/menu-item'
                $defs:
                  Price:
                    type: integer
        `,
        '/foobar.yaml'
      );

      const results = await lintDocumentForTest({ 'component-name-unique': 'error' }, document, []);

      expect(results).toEqual([]);
    });

    it('should report a $defs schema of the root document that another file refers to', async () => {
      const rootBody = outdent`
        openapi: 3.1.0
        info:
          title: Redocly Cafe
          version: 1.0.0
        paths: {}
        components:
          schemas:
            Size:
              type: number
            MenuItem:
              type: object
              $defs:
                Size:
                  type: string
            Order:
              $ref: '/order.yaml'
      `;
      const additionalDocuments = [
        { absoluteRef: '/foobar.yaml', body: rootBody },
        {
          absoluteRef: '/order.yaml',
          body: outdent`
            type: object
            properties:
              size:
                $ref: '/foobar.yaml#/components/schemas/MenuItem/$defs/Size'
          `,
        },
      ];

      const results = await lintDocumentForTest(
        { 'component-name-unique': 'error' },
        parseYamlToDocument(rootBody, '/foobar.yaml'),
        additionalDocuments
      );

      expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
        [
          {
            "location": [
              {
                "pointer": "#/components/schemas/Size",
                "reportOnKey": false,
                "source": "/foobar.yaml",
              },
            ],
            "message": "Component 'schemas/Size' is not unique. It is also defined at:
        - /foobar.yaml#/components/schemas/MenuItem/$defs/Size",
            "reference": "https://redocly.com/docs/cli/rules/oas/component-name-unique",
            "ruleId": "component-name-unique",
            "severity": "error",
            "suggest": [],
          },
          {
            "location": [
              {
                "pointer": "#/components/schemas/MenuItem/$defs/Size",
                "reportOnKey": false,
                "source": "/foobar.yaml",
              },
            ],
            "message": "Component 'schemas/Size' is not unique. It is also defined at:
        - /foobar.yaml#/components/schemas/Size",
            "reference": "https://redocly.com/docs/cli/rules/oas/component-name-unique",
            "ruleId": "component-name-unique",
            "severity": "error",
            "suggest": [],
          },
        ]
      `);
    });

    it('should report a referenced $defs schema of another file', async () => {
      const document = parseYamlToDocument(
        outdent`
          openapi: 3.1.0
          info:
            title: Redocly Cafe
            version: 1.0.0
          paths: {}
          components:
            schemas:
              Quantity:
                type: number
              Order:
                $ref: '/order.yaml'
        `,
        '/foobar.yaml'
      );
      const additionalDocuments = [
        {
          absoluteRef: '/order.yaml',
          body: outdent`
            type: object
            properties:
              quantity:
                $ref: '#/$defs/Quantity'
            $defs:
              Quantity:
                type: integer
          `,
        },
      ];

      const results = await lintDocumentForTest(
        { 'component-name-unique': 'error' },
        document,
        additionalDocuments
      );

      expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
        [
          {
            "location": [
              {
                "pointer": "#/components/schemas/Quantity",
                "reportOnKey": false,
                "source": "/foobar.yaml",
              },
            ],
            "message": "Component 'schemas/Quantity' is not unique. It is also defined at:
        - /order.yaml#/$defs/Quantity",
            "reference": "https://redocly.com/docs/cli/rules/oas/component-name-unique",
            "ruleId": "component-name-unique",
            "severity": "error",
            "suggest": [],
          },
          {
            "location": [
              {
                "pointer": "#/$defs/Quantity",
                "reportOnKey": false,
                "source": "/order.yaml",
              },
            ],
            "message": "Component 'schemas/Quantity' is not unique. It is also defined at:
        - /foobar.yaml#/components/schemas/Quantity",
            "reference": "https://redocly.com/docs/cli/rules/oas/component-name-unique",
            "ruleId": "component-name-unique",
            "severity": "error",
            "suggest": [],
          },
        ]
      `);
    });
  });
});

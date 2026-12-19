import { outdent } from 'outdent';

import { parseYamlToDocument, replaceSourceWithRef } from '../../../../__tests__/utils.js';
import { createConfig } from '../../../config/index.js';
import { lintDocument } from '../../../lint.js';
import { BaseResolver } from '../../../resolve.js';

describe('Oas3 security-defined', () => {
  it('should report on securityRequirements object if security scheme is not defined in components', async () => {
    const document = parseYamlToDocument(
      outdent`
          openapi: 3.0.0
          paths:
            /pets:
              get:
                security:
                  - some: []`,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'security-defined': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/paths/~1pets/get/security/0/some",
              "reportOnKey": true,
              "source": "foobar.yaml",
            },
          ],
          "message": "There is no \`some\` security scheme defined.",
          "reference": "https://redocly.com/docs/cli/rules/oas/security-defined",
          "ruleId": "security-defined",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should not report if security defined with an empty array', async () => {
    const document = parseYamlToDocument(
      outdent`
          openapi: 3.0.0
          security: []
          paths:`,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'security-defined': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });

  it('should not report if operation security includes an anonymous alternative', async () => {
    const document = parseYamlToDocument(
      outdent`
          openapi: 3.1.0
          info:
            title: Xquik API
            version: '1.0'
          paths:
            /api/v1/x/tweets/search:
              get:
                security:
                  - apiKey: []
                  - oauthBearer: []
                  - {}
          components:
            securitySchemes:
              apiKey:
                type: apiKey
                in: header
                name: x-api-key
              oauthBearer:
                type: http
                scheme: bearer`,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'security-defined': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });

  it('should report if security not defined at all', async () => {
    const document = parseYamlToDocument(
      outdent`
          openapi: 3.0.0
          paths:
            /pets:
              get:
                requestBody:`,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'security-defined': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/paths/~1pets/get",
              "reportOnKey": true,
              "source": "foobar.yaml",
            },
          ],
          "message": "Every operation should have security defined on it or on the root level.",
          "reference": "https://redocly.com/docs/cli/rules/oas/security-defined",
          "ruleId": "security-defined",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should report if security not defined for each operation', async () => {
    const document = parseYamlToDocument(
      outdent`
          openapi: 3.0.0
          paths:
            /pets:
                get:
                  security:
                    - some: []
            /cats:
                get:`,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'security-defined': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/paths/~1pets/get/security/0/some",
              "reportOnKey": true,
              "source": "foobar.yaml",
            },
          ],
          "message": "There is no \`some\` security scheme defined.",
          "reference": "https://redocly.com/docs/cli/rules/oas/security-defined",
          "ruleId": "security-defined",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/paths/~1cats/get",
              "reportOnKey": true,
              "source": "foobar.yaml",
            },
          ],
          "message": "Every operation should have security defined on it or on the root level.",
          "reference": "https://redocly.com/docs/cli/rules/oas/security-defined",
          "ruleId": "security-defined",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should not report on securityRequirements object if security scheme is defined in components', async () => {
    const document = parseYamlToDocument(
      outdent`
      openapi: 3.0.0
      paths:
        /pets:
          get:
            security:
              some: []
      components:
        securitySchemes:
          some:
            type: http
            scheme: basic`,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'security-defined': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });

  it('should not report a security scheme that is a $ref to another security scheme', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.2.0
        info:
          title: Redocly Cafe
          version: 1.0.0
        paths:
          /orders:
            get:
              security:
                - ApiKey: []
                - InternalKey: []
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
      config: await createConfig({ rules: { 'security-defined': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });

  it('should not report if a pathItem is explicitly excluded in the option', async () => {
    const document = parseYamlToDocument(
      outdent`
      openapi: 3.1.0
      paths:
        /excluded:
          get:
            description: Should be skipped.
          post: 
            description: Should be skipped.`,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({
        rules: {
          'security-defined': { exceptions: [{ path: '/excluded' }] },
        },
      }),
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });

  it('should report only those operations without security defined that are not excluded in the options', async () => {
    const document = parseYamlToDocument(
      outdent`
      openapi: 3.1.0
      paths:
        /partially-excluded:
          get:
            description: Should be skipped.
          post: 
            description: Has security.
            security: []
          delete: 
            description: Should have security defined.`,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({
        rules: {
          'security-defined': { exceptions: [{ path: '/partially-excluded', methods: ['GET'] }] },
        },
      }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/paths/~1partially-excluded/delete",
              "reportOnKey": true,
              "source": "foobar.yaml",
            },
          ],
          "message": "Every operation should have security defined on it or on the root level.",
          "reference": "https://redocly.com/docs/cli/rules/oas/security-defined",
          "ruleId": "security-defined",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should report operations from path items that are not excluded', async () => {
    const document = parseYamlToDocument(
      outdent`
      openapi: 3.1.0
      paths:
        /not-excluded:
          get: 
            summary: Should have security defined.`,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({
        rules: { 'security-defined': { exceptions: [{ path: '/excluded' }] } },
      }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/paths/~1not-excluded/get",
              "reportOnKey": true,
              "source": "foobar.yaml",
            },
          ],
          "message": "Every operation should have security defined on it or on the root level.",
          "reference": "https://redocly.com/docs/cli/rules/oas/security-defined",
          "ruleId": "security-defined",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should report a security requirement named with a URI in OpenAPI 3.1', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.1.0
        info:
          title: Redocly Cafe
          version: 1.0.0
        paths:
          /orders:
            post:
              operationId: createOrder
              security:
                - './security.yaml#/components/securitySchemes/apiKey': []
              responses:
                '201':
                  description: Created
      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'security-defined': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/paths/~1orders/post/security/0/.~1security.yaml#~1components~1securitySchemes~1apiKey",
              "reportOnKey": true,
              "source": "foobar.yaml",
            },
          ],
          "message": "There is no \`./security.yaml#/components/securitySchemes/apiKey\` security scheme defined.",
          "reference": "https://redocly.com/docs/cli/rules/oas/security-defined",
          "ruleId": "security-defined",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });
});

describe('Oas3.2 security-defined', () => {
  it('should report only the URIs that do not resolve to a security scheme', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.2.0
        info:
          title: Redocly Cafe
          version: 1.0.0
        paths:
          /orders:
            post:
              operationId: createOrder
              security:
                - '#/components/securitySchemes/apiKey': []
                - '#/components/securitySchemes/missing': []
                - '#/components/schemas/Order': []
                - './security.yaml#/components/securitySchemes/apiKey': []
                - 'urn:cafe:security-schemes:apiKey': []
                - bearerAuth: []
                - bearer auth: []
                - apiKey: []
              responses:
                '201':
                  description: Created
        components:
          schemas:
            Order:
              type: object
          securitySchemes:
            apiKey:
              type: apiKey
              in: header
              name: X-API-Key
      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'security-defined': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/paths/~1orders/post/security/1/#~1components~1securitySchemes~1missing",
              "reportOnKey": true,
              "source": "foobar.yaml",
            },
          ],
          "message": "There is no \`#/components/securitySchemes/missing\` security scheme defined.",
          "reference": "https://redocly.com/docs/cli/rules/oas/security-defined",
          "ruleId": "security-defined",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/paths/~1orders/post/security/2/#~1components~1schemas~1Order",
              "reportOnKey": true,
              "source": "foobar.yaml",
            },
          ],
          "message": "There is no \`#/components/schemas/Order\` security scheme defined.",
          "reference": "https://redocly.com/docs/cli/rules/oas/security-defined",
          "ruleId": "security-defined",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/paths/~1orders/post/security/3/.~1security.yaml#~1components~1securitySchemes~1apiKey",
              "reportOnKey": true,
              "source": "foobar.yaml",
            },
          ],
          "message": "There is no \`./security.yaml#/components/securitySchemes/apiKey\` security scheme defined.",
          "reference": "https://redocly.com/docs/cli/rules/oas/security-defined",
          "ruleId": "security-defined",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/paths/~1orders/post/security/5/bearerAuth",
              "reportOnKey": true,
              "source": "foobar.yaml",
            },
          ],
          "message": "There is no \`bearerAuth\` security scheme defined.",
          "reference": "https://redocly.com/docs/cli/rules/oas/security-defined",
          "ruleId": "security-defined",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/paths/~1orders/post/security/6/bearer auth",
              "reportOnKey": true,
              "source": "foobar.yaml",
            },
          ],
          "message": "There is no \`bearer auth\` security scheme defined.",
          "reference": "https://redocly.com/docs/cli/rules/oas/security-defined",
          "ruleId": "security-defined",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });
});

describe('Oas3.1 security-defined', () => {
  it('should report a name that is a URI, because only OpenAPI 3.2 allows it', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.1.0
        info:
          title: Redocly Cafe
          version: 1.0.0
        paths:
          /orders:
            post:
              operationId: createOrder
              security:
                - '#/components/securitySchemes/apiKey': []
              responses:
                '201':
                  description: Created
        components:
          securitySchemes:
            apiKey:
              type: apiKey
              in: header
              name: X-API-Key
      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'security-defined': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/paths/~1orders/post/security/0/#~1components~1securitySchemes~1apiKey",
              "reportOnKey": true,
              "source": "foobar.yaml",
            },
          ],
          "message": "There is no \`#/components/securitySchemes/apiKey\` security scheme defined.",
          "reference": "https://redocly.com/docs/cli/rules/oas/security-defined",
          "ruleId": "security-defined",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });
});

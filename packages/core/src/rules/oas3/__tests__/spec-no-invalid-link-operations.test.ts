import { outdent } from 'outdent';

import { parseYamlToDocument, replaceSourceWithRef } from '../../../../__tests__/utils.js';
import { createConfig } from '../../../config/index.js';
import { lintDocument } from '../../../lint.js';
import { BaseResolver } from '../../../resolve.js';

describe('spec-no-invalid-link-operations', () => {
  it('should report Links without a valid operation target', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.2.0
        info:
          title: Redocly Cafe
          version: 1.0.0
        paths:
          /orders/{orderId}:
            get:
              operationId: getOrderById
              responses:
                '200':
                  description: OK
                  links:
                    missing: {}
                    both:
                      operationRef: '#/paths/~1orders~1{orderId}/get'
                      operationId: getOrderById
                    unknown:
                      operationId: fetchOrder
                    unresolved:
                      operationRef: '#/paths/~1missing/get'
        components:
          links:
            UnknownOrder:
              operationId: updateOrder
      `,
      'foobar.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'spec-no-invalid-link-operations': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/paths/~1orders~1{orderId}/get/responses/200/links/missing",
              "reportOnKey": false,
              "source": "foobar.yaml",
            },
          ],
          "message": "A Link Object must specify either \`operationRef\` or \`operationId\`.",
          "reference": "https://redocly.com/docs/cli/rules/oas/spec-no-invalid-link-operations",
          "ruleId": "spec-no-invalid-link-operations",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/paths/~1orders~1{orderId}/get/responses/200/links/both/operationId",
              "reportOnKey": false,
              "source": "foobar.yaml",
            },
          ],
          "message": "\`operationRef\` and \`operationId\` are mutually exclusive.",
          "reference": "https://redocly.com/docs/cli/rules/oas/spec-no-invalid-link-operations",
          "ruleId": "spec-no-invalid-link-operations",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/paths/~1orders~1{orderId}/get/responses/200/links/unresolved/operationRef",
              "reportOnKey": false,
              "source": "foobar.yaml",
            },
          ],
          "message": "Can't resolve operationRef \`#/paths/~1missing/get\`.",
          "reference": "https://redocly.com/docs/cli/rules/oas/spec-no-invalid-link-operations",
          "ruleId": "spec-no-invalid-link-operations",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/paths/~1orders~1{orderId}/get/responses/200/links/unknown/operationId",
              "reportOnKey": false,
              "source": "foobar.yaml",
            },
          ],
          "message": "Link operationId \`fetchOrder\` does not match any operation in the API description.",
          "reference": "https://redocly.com/docs/cli/rules/oas/spec-no-invalid-link-operations",
          "ruleId": "spec-no-invalid-link-operations",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/components/links/UnknownOrder/operationId",
              "reportOnKey": false,
              "source": "foobar.yaml",
            },
          ],
          "message": "Link operationId \`updateOrder\` does not match any operation in the API description.",
          "reference": "https://redocly.com/docs/cli/rules/oas/spec-no-invalid-link-operations",
          "ruleId": "spec-no-invalid-link-operations",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should not report Links to existing operations', async () => {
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
              responses:
                '201':
                  description: Created
                  links:
                    byId:
                      operationId: getOrderById
                    byRef:
                      operationRef: '#/paths/~1orders~1{orderId}/get'
                    throughPathItemRef:
                      operationRef: '#/paths/~1menu/get'
                    externalFile:
                      operationRef: './link-operation-target.yaml#/get'
                    urn:
                      operationRef: 'urn:example:api#/paths/~1x/get'
          /orders/{orderId}:
            get:
              operationId: getOrderById
              responses:
                '200':
                  description: OK
          /menu:
            $ref: './link-operation-target.yaml'
      `,
      'packages/core/src/rules/oas3/__tests__/fixtures/openapi.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({
        rules: {
          'spec-no-invalid-link-operations': 'error',
          'operation-operationId-unique': 'error',
          'no-unresolved-refs': 'error',
          struct: 'error',
        },
      }),
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });
});

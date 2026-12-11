import { outdent } from 'outdent';

import { parseYamlToDocument, replaceSourceWithRef } from '../../../../__tests__/utils.js';
import { createConfig } from '../../../config/index.js';
import { lintDocument } from '../../../lint.js';
import { BaseResolver } from '../../../resolve.js';

async function lint(
  document: ReturnType<typeof parseYamlToDocument>,
  rules: Record<string, 'error'> = { 'spec-no-invalid-link-operations': 'error' }
) {
  return lintDocument({
    externalRefResolver: new BaseResolver(),
    document,
    config: await createConfig({ rules }),
  });
}

describe('spec-no-invalid-link-operations', () => {
  it('reports missing and mutually exclusive targets, unknown ids, invalid targets, and unresolved refs', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.1.1
        info:
          title: Test
          version: 1.0.0
        paths:
          /links:
            get:
              responses:
                '200':
                  description: OK
                  links:
                    missing: {}
                    both:
                      operationRef: '#/paths/~1pets/get'
                      operationId: getPet
                    unknown:
                      operationId: fetchPet
                    pathItem:
                      operationRef: '#/paths/~1pets'
                    response:
                      operationRef: '#/paths/~1pets/get/responses/200'
                    missingOperation:
                      operationRef: '#/paths/~1pets/delete'
          /pets:
            get:
              operationId: getPet
              responses:
                '200':
                  description: OK
        components:
          links:
            unknown:
              operationId: fetchFromComponent
        `,
      'foobar.yaml'
    );

    const results = await lint(document, {
      'no-unresolved-refs': 'error',
      struct: 'error',
      'spec-no-invalid-link-operations': 'error',
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/paths/~1links/get/responses/200/links/missing",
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
              "pointer": "#/paths/~1links/get/responses/200/links/both/operationId",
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
              "pointer": "#/paths/~1links/get/responses/200/links/pathItem/operationRef",
              "reportOnKey": false,
              "source": "foobar.yaml",
            },
          ],
          "message": "\`operationRef\` must point to an Operation Object.",
          "reference": "https://redocly.com/docs/cli/rules/oas/spec-no-invalid-link-operations",
          "ruleId": "spec-no-invalid-link-operations",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/paths/~1links/get/responses/200/links/response/operationRef",
              "reportOnKey": false,
              "source": "foobar.yaml",
            },
          ],
          "message": "\`operationRef\` must point to an Operation Object.",
          "reference": "https://redocly.com/docs/cli/rules/oas/spec-no-invalid-link-operations",
          "ruleId": "spec-no-invalid-link-operations",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/paths/~1links/get/responses/200/links/missingOperation/operationRef",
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
        {
          "location": [
            {
              "pointer": "#/paths/~1links/get/responses/200/links/unknown/operationId",
              "reportOnKey": false,
              "source": "foobar.yaml",
            },
          ],
          "message": "Link operationId \`fetchPet\` does not match any operation in the API description.",
          "reference": "https://redocly.com/docs/cli/rules/oas/spec-no-invalid-link-operations",
          "ruleId": "spec-no-invalid-link-operations",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/components/links/unknown/operationId",
              "reportOnKey": false,
              "source": "foobar.yaml",
            },
          ],
          "message": "Link operationId \`fetchFromComponent\` does not match any operation in the API description.",
          "reference": "https://redocly.com/docs/cli/rules/oas/spec-no-invalid-link-operations",
          "ruleId": "spec-no-invalid-link-operations",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('resolves operationIds after visiting links and counts callback, webhook, and component operations', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.1.1
        info:
          title: Test
          version: 1.0.0
        paths:
          /relay:
            get:
              responses:
                '200':
                  description: OK
                  links:
                    later:
                      operationId: getPet
          /pets:
            get:
              operationId: getPet
              responses:
                '200':
                  description: OK
          /callback-source:
            get:
              callbacks:
                onEvent:
                  '{$request.body#/url}':
                    post:
                      operationId: callbackOperation
                      responses:
                        '200':
                          description: OK
        webhooks:
          event:
            post:
              operationId: webhookOperation
              responses:
                '200':
                  description: OK
        components:
          pathItems:
            reusable:
              get:
                operationId: reusableOperation
                responses:
                  '200':
                    description: OK
          links:
            callback:
              operationId: callbackOperation
            webhook:
              operationId: webhookOperation
            reusable:
              operationId: reusableOperation
        `,
      'foobar.yaml'
    );

    const results = await lint(document);

    expect(replaceSourceWithRef(results)).toEqual([]);
  });

  it('accepts operationRefs to paths, callbacks, webhooks, and reusable path items without duplicate visits', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.1.1
        info:
          title: Test
          version: 1.0.0
        paths:
          /links:
            get:
              responses:
                '200':
                  description: OK
                  links:
                    templated:
                      operationRef: '#/paths/~1pets~1{petId}/get'
                    encoded:
                      operationRef: '#/paths/~1pets~1%7BpetId%7D/get'
                    callback:
                      operationRef: '#/paths/~1callback-source/get/callbacks/onEvent/~1events/post'
                    webhook:
                      operationRef: '#/webhooks/event/post'
                    reusable:
                      operationRef: '#/components/pathItems/reusable/get'
                    absolute:
                      operationRef: 'https://example.com/oad.yaml#/paths/~1x/get'
          /pets/{petId}:
            get:
              operationId: getPet
              responses:
                '200':
                  description: OK
          /callback-source:
            get:
              callbacks:
                onEvent:
                  '{$request.body#/url}':
                    post:
                      operationId: callbackOperation
                      responses:
                        '200':
                          description: OK
        webhooks:
          event:
            post:
              operationId: webhookOperation
              responses:
                '200':
                  description: OK
        components:
          pathItems:
            reusable:
              get:
                operationId: reusableOperation
                responses:
                  '200':
                    description: OK
        `,
      'foobar.yaml'
    );

    const results = await lint(document, {
      'operation-operationId-unique': 'error',
      'spec-no-invalid-link-operations': 'error',
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });

  it('accepts query and additional operations in OAS 3.2', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.2.0
        info:
          title: Test
          version: 1.0.0
        paths:
          /links:
            get:
              responses:
                '200':
                  description: OK
                  links:
                    query:
                      operationRef: '#/paths/~1items/query'
                    additional:
                      operationRef: '#/paths/~1items/additionalOperations/checkout'
          /items:
            query:
              operationId: queryItems
              responses:
                '200':
                  description: OK
            additionalOperations:
              checkout:
                operationId: checkoutItems
                responses:
                  '200':
                    description: OK
        `,
      'foobar.yaml'
    );

    const results = await lint(document);

    expect(replaceSourceWithRef(results)).toEqual([]);
  });

  it('resolves relative operationRefs and operationIds from referenced external path items', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.1.1
        info:
          title: Test
          version: 1.0.0
        paths:
          /links:
            get:
              responses:
                '200':
                  description: OK
                  links:
                    byRef:
                      operationRef: './link-operation-target.yaml#/paths/~1external/get'
                    byId:
                      operationId: externalOperation
        `,
      'packages/core/src/rules/oas3/__tests__/fixtures/root.yaml'
    );

    const results = await lint(document);

    expect(replaceSourceWithRef(results)).toEqual([]);
  });

  it('does not validate an operationRef target as an Operation when the Link rule is disabled', async () => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.1.1
        info:
          title: Test
          version: 1.0.0
        paths:
          /links:
            get:
              responses:
                '200':
                  description: OK
                  links:
                    invalidTarget:
                      operationRef: '#/paths/~1pets'
          /pets:
            get:
              responses:
                '200':
                  description: OK
        `,
      'foobar.yaml'
    );

    const results = await lint(document, { struct: 'error' });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });
});

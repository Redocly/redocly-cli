import { outdent } from 'outdent';

import { parseYamlToDocument, replaceSourceWithRef } from '../../../../__tests__/utils.js';
import { createConfig } from '../../../config/index.js';
import { lintDocument } from '../../../lint.js';
import { BaseResolver } from '../../../resolve.js';

describe('Arazzo spec-no-invalid-jsonpath-expressions', () => {
  it('reports the conditions of the jsonpath criteria that do not follow the RFC 9535 syntax', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: '1.0.1'
        info:
          title: Cafe workflows
          version: 1.0.0
        sourceDescriptions:
          - name: cafe-api
            type: openapi
            url: openapi.yaml
        workflows:
          - workflowId: place-order
            steps:
              - stepId: create-order
                operationId: createOrder
                successCriteria:
                  - condition: $statusCode == 201
                  - context: $response.body
                    condition: $.id != null
                    type: jsonpath
                onFailure:
                  - name: retry-create-order
                    type: retry
                    criteria:
                      - context: $response.body
                        condition: $.errors[*
                        type:
                          type: jsonpath
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({
        rules: { 'spec-no-invalid-jsonpath-expressions': 'error' },
      }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/0/successCriteria/1/condition",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "\`$.id != null\` is not a valid JSONPath expression (RFC 9535).",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/spec-no-invalid-jsonpath-expressions",
          "ruleId": "spec-no-invalid-jsonpath-expressions",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/0/onFailure/0/criteria/0/condition",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "\`$.errors[*\` is not a valid JSONPath expression (RFC 9535).",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/spec-no-invalid-jsonpath-expressions",
          "ruleId": "spec-no-invalid-jsonpath-expressions",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('reports the selectors and the payload replacement targets of an Arazzo 1.1 description', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: '1.1.0'
        info:
          title: Cafe workflows
          version: 1.0.0
        sourceDescriptions:
          - name: cafe-api
            type: openapi
            url: openapi.yaml
        workflows:
          - workflowId: place-order
            steps:
              - stepId: create-order
                operationId: createOrder
                requestBody:
                  contentType: application/json
                  payload:
                    customerName: Alice
                  replacements:
                    - target: customerName
                      targetSelectorType: jsonpath
                      value: Bob
                successCriteria:
                  - context: $response.body
                    condition: $.id != null
                    type:
                      type: jsonpath
                      version: rfc9535
                outputs:
                  orderId:
                    context: $response.body
                    selector: /id
                    type: jsonpath
              - stepId: repeat-order
                operationId: createOrder
                requestBody:
                  contentType: application/json
                  payload:
                    context: $steps.create-order.outputs.order
                    selector: order
                    type: jsonpath
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({
        rules: { 'spec-no-invalid-jsonpath-expressions': 'error' },
      }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/0/successCriteria/0/condition",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "\`$.id != null\` is not a valid JSONPath expression (RFC 9535).",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/spec-no-invalid-jsonpath-expressions",
          "ruleId": "spec-no-invalid-jsonpath-expressions",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/0/outputs/orderId/selector",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "\`/id\` is not a valid JSONPath expression (RFC 9535).",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/spec-no-invalid-jsonpath-expressions",
          "ruleId": "spec-no-invalid-jsonpath-expressions",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/0/requestBody/replacements/0/target",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "\`customerName\` is not a valid JSONPath expression (RFC 9535).",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/spec-no-invalid-jsonpath-expressions",
          "ruleId": "spec-no-invalid-jsonpath-expressions",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/1/requestBody/payload/selector",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "\`order\` is not a valid JSONPath expression (RFC 9535).",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/spec-no-invalid-jsonpath-expressions",
          "ruleId": "spec-no-invalid-jsonpath-expressions",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('does not report valid expressions, embedded runtime expressions, and other expression types', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: '1.1.0'
        info:
          title: Cafe workflows
          version: 1.0.0
        sourceDescriptions:
          - name: cafe-api
            type: openapi
            url: openapi.yaml
        workflows:
          - workflowId: place-order
            steps:
              - stepId: create-order
                operationId: createOrder
                requestBody:
                  contentType: application/json
                  payload:
                    customerName: Alice
                  replacements:
                    - target: $.customerName
                      targetSelectorType: jsonpath
                      value: Bob
                    - target: /customerName
                      value: Bob
                successCriteria:
                  - condition: $statusCode == 201
                  - context: $statusCode
                    condition: ^2
                    type: regex
                  - context: $response.body
                    condition: $[?@.status == 'placed']
                    type: jsonpath
                  - context: $response.body
                    condition: $.items[?(@.quantity == {$inputs.quantity})]
                    type: jsonpath
                  - context: $response.body
                    condition: $.items[(@.length-1)]
                    type:
                      type: jsonpath
                      version: draft-goessner-dispatch-jsonpath-00
                outputs:
                  orderId:
                    context: $response.body
                    selector: /id
                    type: jsonpointer
                  firstItemId:
                    context: $response.body
                    selector: $.items[0].id
                    type: jsonpath
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({
        rules: { 'spec-no-invalid-jsonpath-expressions': 'error' },
      }),
    });

    expect(results).toEqual([]);
  });
});

import { outdent } from 'outdent';

import { parseYamlToDocument, replaceSourceWithRef } from '../../../../__tests__/utils.js';
import { createConfig } from '../../../config/index.js';
import { lintDocument } from '../../../lint.js';
import { BaseResolver } from '../../../resolve.js';

describe('Arazzo no-message-expression-without-asyncapi', () => {
  it('reports $message in a step that calls an OpenAPI operation or a workflow', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: 1.1.0
        info:
          title: Cafe workflows
          version: 1.0.0
        sourceDescriptions:
          - name: cafe-api
            type: openapi
            url: openapi.yaml
          - name: cafe-loyalty
            type: openapi
            url: loyalty.yaml
          - name: cafe-workflows
            type: arazzo
            url: workflows.arazzo.yaml
        workflows:
          - workflowId: place-order
            steps:
              - stepId: create-order
                operationId: createOrder
                requestBody:
                  payload:
                    customer:
                      name: $message.payload#/customerName
                successCriteria:
                  - condition: $statusCode == 201 && $message.payload#/status == 'placed'
                onSuccess:
                  - name: finish
                    type: end
                    criteria:
                      - context: $message.payload
                        condition: $.status
                        type: jsonpath
                onFailure:
                  - name: notify
                    type: goto
                    workflowId: notify-customer
                    parameters:
                      - name: status
                        value: $message.payload#/status
                outputs:
                  orderId: $message.payload#/id
                  server: Served by {$message.header.Server}
              - stepId: get-order
                operationPath: '{$sourceDescriptions.cafe-api.url}#/paths/~1orders~1{orderId}/get'
                parameters:
                  - name: orderId
                    in: path
                    value: $message.payload#/id
              - stepId: notify-customer
                workflowId: notify-customer
                parameters:
                  - name: status
                    value: $message.payload#/status
              - stepId: ping
                x-operation:
                  url: http://localhost:4000/ping
                  method: post
                outputs:
                  orderId: $message.payload#/id
          - workflowId: notify-customer
            steps:
              - stepId: list-orders
                operationId: listOrders
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({
        rules: { 'no-message-expression-without-asyncapi': 'error' },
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
          "message": "\`$message\` has no value in this step. Only a step that calls an AsyncAPI operation receives a message.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/no-message-expression-without-asyncapi",
          "ruleId": "no-message-expression-without-asyncapi",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/0/onSuccess/0/criteria/0/context",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "\`$message\` has no value in this step. Only a step that calls an AsyncAPI operation receives a message.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/no-message-expression-without-asyncapi",
          "ruleId": "no-message-expression-without-asyncapi",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/0/onFailure/0/parameters/0/value",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "\`$message\` has no value in this step. Only a step that calls an AsyncAPI operation receives a message.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/no-message-expression-without-asyncapi",
          "ruleId": "no-message-expression-without-asyncapi",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/0/outputs/orderId",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "\`$message\` has no value in this step. Only a step that calls an AsyncAPI operation receives a message.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/no-message-expression-without-asyncapi",
          "ruleId": "no-message-expression-without-asyncapi",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/0/outputs/server",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "\`$message\` has no value in this step. Only a step that calls an AsyncAPI operation receives a message.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/no-message-expression-without-asyncapi",
          "ruleId": "no-message-expression-without-asyncapi",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/0/requestBody/payload/customer/name",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "\`$message\` has no value in this step. Only a step that calls an AsyncAPI operation receives a message.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/no-message-expression-without-asyncapi",
          "ruleId": "no-message-expression-without-asyncapi",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/1/parameters/0/value",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "\`$message\` has no value in this step. Only a step that calls an AsyncAPI operation receives a message.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/no-message-expression-without-asyncapi",
          "ruleId": "no-message-expression-without-asyncapi",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/2/parameters/0/value",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "\`$message\` has no value in this step. Only a step that calls an AsyncAPI operation receives a message.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/no-message-expression-without-asyncapi",
          "ruleId": "no-message-expression-without-asyncapi",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/3/outputs/orderId",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "\`$message\` has no value in this step. Only a step that calls an AsyncAPI operation receives a message.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/no-message-expression-without-asyncapi",
          "ruleId": "no-message-expression-without-asyncapi",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('reports $message in a step that names an OpenAPI source description with the short form', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: 1.1.0
        info:
          title: Cafe workflows
          version: 1.0.0
        sourceDescriptions:
          - name: cafe-api
            type: openapi
            url: openapi.yaml
          - name: cafe-events
            type: asyncapi
            url: asyncapi.yaml
        workflows:
          - workflowId: place-order
            steps:
              - stepId: create-order
                operationId: cafe-api.createOrder
                outputs:
                  orderId: $message.payload#/id
              - stepId: receive-order-update
                operationId: cafe-events.orderUpdated
                action: receive
                outputs:
                  status: $message.payload#/status
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({
        rules: { 'no-message-expression-without-asyncapi': 'error' },
      }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/0/outputs/orderId",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "\`$message\` has no value in this step. Only a step that calls an AsyncAPI operation receives a message.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/no-message-expression-without-asyncapi",
          "ruleId": "no-message-expression-without-asyncapi",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('does not report $message in an AsyncAPI step or in plain text', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: 1.1.0
        info:
          title: Cafe workflows
          version: 1.0.0
        sourceDescriptions:
          - name: cafe-api
            type: openapi
            url: openapi.yaml
          - name: cafe-events
            type: asyncapi
            url: asyncapi.yaml
          - name: cafe-untyped
            url: untyped.yaml
        workflows:
          - workflowId: place-order
            steps:
              - stepId: create-order
                operationId: $sourceDescriptions.cafe-api.createOrder
                requestBody:
                  payload:
                    note: Read the $message.payload section of the guide.
                outputs:
                  orderId: $response.body#/id
              - stepId: receive-order-update
                operationId: $sourceDescriptions.cafe-events.orderUpdated
                action: receive
                successCriteria:
                  - condition: $message.payload#/status == 'ready'
                outputs:
                  status: $message.payload#/status
              - stepId: receive-order-receipt
                channelPath: '{$sourceDescriptions.cafe-events.url}#/channels/orderReceipts'
                action: receive
                outputs:
                  total: $message.payload#/total
              - stepId: receive-untyped
                operationId: $sourceDescriptions.cafe-untyped.orderUpdated
                outputs:
                  status: $message.payload#/status
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({
        rules: { 'no-message-expression-without-asyncapi': 'error' },
      }),
    });

    expect(results).toEqual([]);
  });

  it('does not report a step that names no source description when the source descriptions differ', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: 1.1.0
        info:
          title: Cafe workflows
          version: 1.0.0
        sourceDescriptions:
          - name: orderCreated
            type: openapi
            url: openapi.yaml
          - type: asyncapi
            url: asyncapi.yaml
          - name: orderUpdated
            type: arazzo
            url: order-updated.arazzo.yaml
        workflows:
          - workflowId: track-order
            steps:
              - stepId: receive-order-created
                operationId: orderCreated
                action: receive
                outputs:
                  status: $message.payload#/status
              - stepId: receive-order-update
                operationId: orderUpdated
                action: receive
                outputs:
                  status: $message.payload#/status
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({
        rules: { 'no-message-expression-without-asyncapi': 'error' },
      }),
    });

    expect(results).toEqual([]);
  });

  it('does not report a step with channelPath that names no source description', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: 1.1.0
        info:
          title: Cafe workflows
          version: 1.0.0
        sourceDescriptions:
          - name: cafe-api
            type: openapi
            url: openapi.yaml
        workflows:
          - workflowId: track-order
            steps:
              - stepId: receive-order-update
                channelPath: '#/channels/orderUpdates'
                action: receive
                outputs:
                  status: $message.payload#/status
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({
        rules: { 'no-message-expression-without-asyncapi': 'error' },
      }),
    });

    expect(results).toEqual([]);
  });

  it('does not report an Arazzo 1.0 description, where $message is not an expression', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: 1.0.1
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
                outputs:
                  orderId: $message.payload#/id
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({
        rules: { 'no-message-expression-without-asyncapi': 'error' },
      }),
    });

    expect(results).toEqual([]);
  });

  it('does not stop the lint when sourceDescriptions is not a list', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: 1.1.0
        info:
          title: Cafe workflows
          version: 1.0.0
        sourceDescriptions:
          cafe-api:
            type: openapi
            url: openapi.yaml
        workflows:
          - workflowId: place-order
            steps:
              - stepId: create-order
                operationId: createOrder
                outputs:
                  orderId: $message.payload#/id
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({
        rules: { 'no-message-expression-without-asyncapi': 'error' },
      }),
    });

    expect(results).toEqual([]);
  });
});

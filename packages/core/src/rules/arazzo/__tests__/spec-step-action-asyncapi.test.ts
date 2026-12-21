import { outdent } from 'outdent';

import { parseYamlToDocument, replaceSourceWithRef } from '../../../../__tests__/utils.js';
import { createConfig } from '../../../config/index.js';
import { lintDocument } from '../../../lint.js';
import { BaseResolver } from '../../../resolve.js';

describe('Arazzo spec-step-action-asyncapi', () => {
  it('reports the action of a step that calls an OpenAPI operation or runs a workflow', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: 1.1.0
        info:
          title: Cool API
          version: 1.0.0
        sourceDescriptions:
          - name: cafe-api
            type: openapi
            url: openapi.yaml
          - name: cafe-events
            type: asyncapi
            url: asyncapi.yaml
        workflows:
          - workflowId: create-order
            steps:
              - stepId: create-order
                operationId: $sourceDescriptions.cafe-api.createOrder
                action: send
              - stepId: ping
                x-operation:
                  url: http://localhost:4000/ping
                  method: post
                action: send
          - workflowId: order-for-ada
            steps:
              - stepId: create-order
                workflowId: create-order
                action: send
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({
        rules: { 'spec-step-action-asyncapi': 'error' },
      }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/0/action",
              "reportOnKey": true,
              "source": "arazzo.yaml",
            },
          ],
          "message": "The \`action\` field applies only to AsyncAPI steps. Remove it from a step that runs a workflow or calls an OpenAPI operation.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/spec-step-action-asyncapi",
          "ruleId": "spec-step-action-asyncapi",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/1/action",
              "reportOnKey": true,
              "source": "arazzo.yaml",
            },
          ],
          "message": "The \`action\` field applies only to AsyncAPI steps. Remove it from a step that runs a workflow or calls an OpenAPI operation.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/spec-step-action-asyncapi",
          "ruleId": "spec-step-action-asyncapi",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/1/steps/0/action",
              "reportOnKey": true,
              "source": "arazzo.yaml",
            },
          ],
          "message": "The \`action\` field applies only to AsyncAPI steps. Remove it from a step that runs a workflow or calls an OpenAPI operation.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/spec-step-action-asyncapi",
          "ruleId": "spec-step-action-asyncapi",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('reports a step that calls an AsyncAPI operation and has no action', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: 1.1.0
        info:
          title: Cool API
          version: 1.0.0
        sourceDescriptions:
          - name: cafe-api
            type: openapi
            url: openapi.yaml
          - name: cafe-events
            type: asyncapi
            url: asyncapi.yaml
        workflows:
          - workflowId: create-order
            steps:
              - stepId: create-order
                operationId: $sourceDescriptions.cafe-api.createOrder
              - stepId: send-order
                operationId: $sourceDescriptions.cafe-events.sendOrder
              - stepId: receive-order-status
                operationId: cafe-events.receiveOrderStatus
              - stepId: receive-order-ready
                operationId: $sourceDescriptions.cafe-events.receiveOrderReady
                action: receive
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({
        rules: { 'spec-step-action-asyncapi': 'error' },
      }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/1/operationId",
              "reportOnKey": true,
              "source": "arazzo.yaml",
            },
          ],
          "message": "A step that calls an AsyncAPI operation must have the \`action\` field. Add \`action: send\` or \`action: receive\`.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/spec-step-action-asyncapi",
          "ruleId": "spec-step-action-asyncapi",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/2/operationId",
              "reportOnKey": true,
              "source": "arazzo.yaml",
            },
          ],
          "message": "A step that calls an AsyncAPI operation must have the \`action\` field. Add \`action: send\` or \`action: receive\`.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/spec-step-action-asyncapi",
          "ruleId": "spec-step-action-asyncapi",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('reports a step without action when every source description is an AsyncAPI description', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: 1.1.0
        info:
          title: Cool API
          version: 1.0.0
        sourceDescriptions:
          - name: cafe-events
            type: asyncapi
            url: asyncapi.yaml
        workflows:
          - workflowId: create-order
            steps:
              - stepId: send-order
                operationId: sendOrder
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({
        rules: { 'spec-step-action-asyncapi': 'error' },
      }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/0/operationId",
              "reportOnKey": true,
              "source": "arazzo.yaml",
            },
          ],
          "message": "A step that calls an AsyncAPI operation must have the \`action\` field. Add \`action: send\` or \`action: receive\`.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/spec-step-action-asyncapi",
          "ruleId": "spec-step-action-asyncapi",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('does not report the action of a step that can call an AsyncAPI operation', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: 1.1.0
        info:
          title: Cool API
          version: 1.0.0
        sourceDescriptions:
          - name: cafe-api
            type: openapi
            url: openapi.yaml
          - name: cafe-events
            type: asyncapi
            url: asyncapi.yaml
        workflows:
          - workflowId: create-order
            steps:
              - stepId: send-order
                operationId: $sourceDescriptions.cafe-events.sendOrder
                action: send
              - stepId: receive-order-status
                channelPath: '{$sourceDescriptions.cafe-events.url}#/channels/orderStatus'
                action: receive
              - stepId: receive-order-update
                operationId: receiveOrderUpdate
                action: receive
          - workflowId: order-for-ada
            steps:
              - stepId: create-order
                workflowId: create-order
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({
        rules: { 'spec-step-action-asyncapi': 'error' },
      }),
    });

    expect(results).toEqual([]);
  });

  it('does not report a step of an Arazzo 1.0 description', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: 1.0.1
        info:
          title: Cool API
          version: 1.0.0
        sourceDescriptions:
          - name: cafe-api
            type: openapi
            url: openapi.yaml
        workflows:
          - workflowId: create-order
            steps:
              - stepId: create-order
                operationId: $sourceDescriptions.cafe-api.createOrder
                action: send
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({
        rules: { 'spec-step-action-asyncapi': 'error' },
      }),
    });

    expect(results).toEqual([]);
  });
});

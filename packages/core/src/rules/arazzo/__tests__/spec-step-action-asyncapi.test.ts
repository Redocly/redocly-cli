import { outdent } from 'outdent';

import { parseYamlToDocument, replaceSourceWithRef } from '../../../../__tests__/utils.js';
import { createConfig } from '../../../config/index.js';
import { lintDocument } from '../../../lint.js';
import { BaseResolver } from '../../../resolve.js';

describe('Arazzo spec-step-action-asyncapi', () => {
  it('reports the action of a step that uses workflowId', async () => {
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
        workflows:
          - workflowId: create-order
            steps:
              - stepId: create-order
                operationId: cafe-api.createOrder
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
              "pointer": "#/workflows/1/steps/0/action",
              "reportOnKey": true,
              "source": "arazzo.yaml",
            },
          ],
          "message": "The \`action\` field applies only to AsyncAPI steps. Remove it from the step that uses \`workflowId\`.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/spec-step-action-asyncapi",
          "ruleId": "spec-step-action-asyncapi",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('does not report the action of a step that uses operationId or channelPath', async () => {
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
                operationId: cafe-events.sendOrder
                action: send
              - stepId: receive-order-status
                channelPath: '{$sourceDescriptions.cafe-events.url}#/channels/orderStatus'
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
});

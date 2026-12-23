import { outdent } from 'outdent';

import { parseYamlToDocument, replaceSourceWithRef } from '../../../../__tests__/utils.js';
import { createConfig } from '../../../config/index.js';
import { lintDocument } from '../../../lint.js';
import { BaseResolver } from '../../../resolve.js';

describe('Arazzo spec-sourceDescriptions-defined', () => {
  it('reports the references to a source description that is not defined', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: '1.0.1'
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
                operationPath: '{$sourceDescriptions.bakery-api.url}#/paths/~1orders/post'
              - stepId: track-order
                workflowId: $sourceDescriptions.delivery-workflows.track-order
                onSuccess:
                  - name: send-receipt
                    type: goto
                    workflowId: $sourceDescriptions.billing-workflows.send-receipt
                onFailure:
                  - name: refund-order
                    type: goto
                    workflowId: $sourceDescriptions.billing-workflows.refund-order
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({
        rules: { 'spec-sourceDescriptions-defined': 'error' },
      }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/0/operationPath",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "Source description \`bakery-api\` is not defined in \`sourceDescriptions\`.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/spec-sourcedescriptions-defined",
          "ruleId": "spec-sourceDescriptions-defined",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/1/workflowId",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "Source description \`delivery-workflows\` is not defined in \`sourceDescriptions\`.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/spec-sourcedescriptions-defined",
          "ruleId": "spec-sourceDescriptions-defined",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/1/onSuccess/0/workflowId",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "Source description \`billing-workflows\` is not defined in \`sourceDescriptions\`.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/spec-sourcedescriptions-defined",
          "ruleId": "spec-sourceDescriptions-defined",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/1/onFailure/0/workflowId",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "Source description \`billing-workflows\` is not defined in \`sourceDescriptions\`.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/spec-sourcedescriptions-defined",
          "ruleId": "spec-sourceDescriptions-defined",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('reports the references added in Arazzo 1.1', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: '1.1.0'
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
              - stepId: wait-for-order
                channelPath: '{$sourceDescriptions.order-events.url}#/channels/orderReady'
                action: receive
                dependsOn:
                  - $sourceDescriptions.kitchen-workflows.prepare-order.steps.cook
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({
        rules: { 'spec-sourceDescriptions-defined': 'error' },
      }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/0/channelPath",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "Source description \`order-events\` is not defined in \`sourceDescriptions\`.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/spec-sourcedescriptions-defined",
          "ruleId": "spec-sourceDescriptions-defined",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/0/dependsOn/0",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "Source description \`kitchen-workflows\` is not defined in \`sourceDescriptions\`.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/spec-sourcedescriptions-defined",
          "ruleId": "spec-sourceDescriptions-defined",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('reports an operationPath and a channelPath that reference no source description', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: '1.1.0'
        info:
          title: Cafe workflows
          version: 1.0.0
        sourceDescriptions:
          - name: cafe-api
            type: openapi
            url: cafe.yaml
          - name: order-events
            type: asyncapi
            url: order-events.yaml
        workflows:
          - workflowId: place-order
            steps:
              - stepId: create-order
                operationPath: '#/paths/~1orders/post'
              - stepId: wait-for-order
                channelPath: orderReady
                action: receive
              - stepId: list-menu-items
                operationPath: 'order-events.yaml#/paths/~1menu/get'
              - stepId: wait-for-delivery
                channelPath: 'order-events.yaml#/channels/orderDelivered'
                action: receive
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({
        rules: { 'spec-sourceDescriptions-defined': 'error' },
      }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/0/operationPath",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "The \`operationPath\` must reference a source description with a runtime expression, for example \`{$sourceDescriptions.<name>.url}\`.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/spec-sourcedescriptions-defined",
          "ruleId": "spec-sourceDescriptions-defined",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/1/channelPath",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "The \`channelPath\` must reference a source description with a runtime expression, for example \`{$sourceDescriptions.<name>.url}\`.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/spec-sourcedescriptions-defined",
          "ruleId": "spec-sourceDescriptions-defined",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/2/operationPath",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "The \`operationPath\` must reference a source description with a runtime expression, for example \`{$sourceDescriptions.<name>.url}\`.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/spec-sourcedescriptions-defined",
          "ruleId": "spec-sourceDescriptions-defined",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/3/channelPath",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "The \`channelPath\` must reference a source description with a runtime expression, for example \`{$sourceDescriptions.<name>.url}\`.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/spec-sourcedescriptions-defined",
          "ruleId": "spec-sourceDescriptions-defined",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('does not report the references to defined source descriptions', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: '1.0.1'
        info:
          title: Cafe workflows
          version: 1.0.0
        sourceDescriptions:
          - name: cafe-api
            type: openapi
            url: cafe.yaml
          - name: delivery-workflows
            type: arazzo
            url: delivery.arazzo.yaml
          - name: menu-api
            url: menu.yaml
        workflows:
          - workflowId: place-order
            steps:
              - stepId: list-menu-items
                operationId: $sourceDescriptions.cafe-api.listMenuItems
              - stepId: create-order
                operationPath: '{$sourceDescriptions.cafe-api.url}#/paths/~1orders/post'
              - stepId: get-order
                operationId: getOrderById
              - stepId: list-menu-items-by-url
                operationPath: 'cafe.yaml#/paths/~1menu/get'
              - stepId: list-menu-items-by-url-without-type
                operationPath: 'menu.yaml#/paths/~1menu/get'
              - stepId: track-order
                workflowId: $sourceDescriptions.delivery-workflows.track-order
                onFailure:
                  - name: retry-delivery
                    type: goto
                    workflowId: $sourceDescriptions.delivery-workflows.retry-delivery
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({
        rules: { 'spec-sourceDescriptions-defined': 'error' },
      }),
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });

  it('does not report the workflowId of an action with the end type', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: '1.0.1'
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
                operationId: $sourceDescriptions.cafe-api.createOrder
                onSuccess:
                  - name: finish
                    type: end
                    workflowId: $sourceDescriptions.delivery-workflows.track-order
                onFailure:
                  - name: stop
                    type: end
                    workflowId: $sourceDescriptions.delivery-workflows.cancel-delivery
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({
        rules: { 'spec-sourceDescriptions-defined': 'error' },
      }),
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });
});

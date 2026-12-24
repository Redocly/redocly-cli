import { outdent } from 'outdent';

import { parseYamlToDocument, replaceSourceWithRef } from '../../../../__tests__/utils.js';
import { createConfig } from '../../../config/index.js';
import { lintDocument } from '../../../lint.js';
import { BaseResolver } from '../../../resolve.js';

describe('Arazzo no-dependsOn-cycles', () => {
  it('should report workflows that depend on each other', async () => {
    const documentWithCycles = parseYamlToDocument(
      outdent`
        arazzo: 1.0.1
        info:
          title: Redocly Cafe ordering workflows
          version: 1.0.0
        sourceDescriptions:
          - name: cafe-api
            type: openapi
            url: cafe.yaml
        workflows:
          - workflowId: list-menu
            dependsOn:
              - list-menu
            steps:
              - stepId: list-menu-items
                operationId: listMenuItems
          - workflowId: pay-order
            dependsOn:
              - place-order
            steps:
              - stepId: get-order
                operationId: getOrderById
          - workflowId: place-order
            dependsOn:
              - register-client
              - prepare-order
            steps:
              - stepId: create-order
                operationId: createOrder
          - workflowId: prepare-order
            dependsOn:
              - check-order
            steps:
              - stepId: update-order
                operationId: updateOrder
          - workflowId: check-order
            dependsOn:
              - place-order
            steps:
              - stepId: list-orders
                operationId: listOrders
          - workflowId: register-client
            steps:
              - stepId: register-client
                operationId: registerOAuth2Client
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document: documentWithCycles,
      config: await createConfig({
        rules: { 'no-dependsOn-cycles': 'error' },
      }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/workflows/0/dependsOn/0",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "The workflow \`list-menu\` can never run, because it depends on itself: list-menu → list-menu.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/no-dependson-cycles",
          "ruleId": "no-dependsOn-cycles",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/2/dependsOn/1",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "The workflow \`place-order\` can never run, because it depends on itself: place-order → prepare-order → check-order → place-order.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/no-dependson-cycles",
          "ruleId": "no-dependsOn-cycles",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should not report workflows that share a dependency without a cycle', async () => {
    const documentWithSharedDependencies = parseYamlToDocument(
      outdent`
        arazzo: 1.0.1
        info:
          title: Redocly Cafe ordering workflows
          version: 1.0.0
        sourceDescriptions:
          - name: cafe-api
            type: openapi
            url: cafe.yaml
          - name: loyalty
            type: arazzo
            url: loyalty.arazzo.yaml
        workflows:
          - workflowId: pay-order
            dependsOn:
              - place-order
              - check-order
              - $sourceDescriptions.loyalty.pay-order
            steps:
              - stepId: get-order
                operationId: getOrderById
          - workflowId: place-order
            dependsOn:
              - register-client
            steps:
              - stepId: create-order
                operationId: createOrder
          - workflowId: check-order
            dependsOn:
              - register-client
              - place-order
            steps:
              - stepId: list-orders
                operationId: listOrders
          - workflowId: register-client
            steps:
              - stepId: register-client
                operationId: registerOAuth2Client
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document: documentWithSharedDependencies,
      config: await createConfig({
        rules: { 'no-dependsOn-cycles': 'error' },
      }),
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });

  it('should report steps that depend on each other', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: 1.1.0
        info:
          title: Redocly Cafe
          version: 1.0.0
        sourceDescriptions:
          - name: cafe-api
            type: openapi
            url: openapi.yaml
        workflows:
          - workflowId: place-order
            steps:
              - stepId: create-order
                operationId: cafe-api.createOrder
                dependsOn:
                  - get-order
              - stepId: get-order
                operationId: cafe-api.getOrderById
                dependsOn:
                  - list-orders
                  - create-order
              - stepId: list-orders
                operationId: cafe-api.listOrders
                dependsOn:
                  - $workflows.browse-menu.steps.list-menu-items
          - workflowId: browse-menu
            steps:
              - stepId: list-menu-items
                operationId: cafe-api.listMenuItems
                dependsOn:
                  - $workflows.place-order.steps.list-orders
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({
        arazzo1_1Rules: { 'no-dependsOn-cycles': 'error' },
      }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/0/dependsOn/0",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "The step \`create-order\` of the workflow \`place-order\` can never run, because it depends on itself: create-order → get-order → create-order.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/no-dependson-cycles",
          "ruleId": "no-dependsOn-cycles",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/2/dependsOn/0",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "The step \`list-orders\` of the workflow \`place-order\` can never run, because it depends on itself: list-orders → $workflows.browse-menu.steps.list-menu-items → list-orders.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/no-dependson-cycles",
          "ruleId": "no-dependsOn-cycles",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should name the workflow of a cycle through a step that two workflows share with $ref', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: 1.1.0
        info:
          title: Redocly Cafe
          version: 1.0.0
        sourceDescriptions:
          - name: cafe-api
            type: openapi
            url: openapi.yaml
        workflows:
          - workflowId: place-order
            steps:
              - $ref: '#/components/x-steps/get-order'
              - stepId: create-order
                operationId: cafe-api.createOrder
          - workflowId: update-order
            steps:
              - $ref: '#/components/x-steps/get-order'
              - stepId: create-order
                operationId: cafe-api.createOrder
                dependsOn:
                  - get-order
        components:
          x-steps:
            get-order:
              stepId: get-order
              operationId: cafe-api.getOrderById
              dependsOn:
                - create-order
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({
        arazzo1_1Rules: { 'no-dependsOn-cycles': 'error' },
      }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/components/x-steps/get-order/dependsOn/0",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "The step \`get-order\` of the workflow \`update-order\` can never run, because it depends on itself: get-order → create-order → get-order.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/no-dependson-cycles",
          "ruleId": "no-dependsOn-cycles",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should show the steps of a cycle when a workflowId contains `.steps.`', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: 1.1.0
        info:
          title: Redocly Cafe
          version: 1.0.0
        sourceDescriptions:
          - name: cafe-api
            type: openapi
            url: openapi.yaml
        workflows:
          - workflowId: order
            steps:
              - stepId: create-order
                operationId: cafe-api.createOrder
                dependsOn:
                  - $workflows.order.steps.v2.steps.get-order
          - workflowId: order.steps.v2
            steps:
              - stepId: get-order
                operationId: cafe-api.getOrderById
                dependsOn:
                  - $workflows.order.steps.create-order
              - stepId: list-orders
                operationId: cafe-api.listOrders
                dependsOn:
                  - list-orders
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({
        arazzo1_1Rules: { 'no-dependsOn-cycles': 'error' },
      }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/0/dependsOn/0",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "The step \`create-order\` of the workflow \`order\` can never run, because it depends on itself: create-order → $workflows.order.steps.v2.steps.get-order → create-order.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/no-dependson-cycles",
          "ruleId": "no-dependsOn-cycles",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/1/steps/1/dependsOn/0",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "The step \`list-orders\` of the workflow \`order.steps.v2\` can never run, because it depends on itself: list-orders → list-orders.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/no-dependson-cycles",
          "ruleId": "no-dependsOn-cycles",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should skip a `null` item of workflows, of steps, and of dependsOn', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: 1.1.0
        info:
          title: Redocly Cafe
          version: 1.0.0
        sourceDescriptions:
          - name: cafe-api
            type: openapi
            url: openapi.yaml
        workflows:
          - null
          - workflowId: browse-menu
            dependsOn: place-order
            steps: null
          - workflowId: place-order
            dependsOn:
              - null
              - browse-menu
            steps:
              - null
              - stepId: list-orders
                operationId: cafe-api.listOrders
                dependsOn: list-orders
              - stepId: create-order
                operationId: cafe-api.createOrder
                dependsOn:
                  - null
                  - list-orders
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({
        arazzo1_1Rules: { 'no-dependsOn-cycles': 'error' },
      }),
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });
});

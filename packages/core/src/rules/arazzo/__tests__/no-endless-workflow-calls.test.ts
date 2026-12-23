import { outdent } from 'outdent';

import { parseYamlToDocument, replaceSourceWithRef } from '../../../../__tests__/utils.js';
import { createConfig } from '../../../config/index.js';
import { lintDocument } from '../../../lint.js';
import { BaseResolver } from '../../../resolve.js';

describe('Arazzo no-endless-workflow-calls', () => {
  it('reports workflows whose first steps call each other', async () => {
    const document = parseYamlToDocument(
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
          - workflowId: order-for-ada
            steps:
              - stepId: list-menu
                workflowId: list-menu
          - workflowId: list-menu
            steps:
              - stepId: list-orders
                workflowId: list-orders
              - stepId: list-menu-items
                operationId: listMenuItems
          - workflowId: list-orders
            steps:
              - $ref: '#/components/x-steps/list-menu'
          - workflowId: place-order
            steps:
              - stepId: place-order
                workflowId: place-order
        components:
          x-steps:
            list-menu:
              stepId: list-menu
              workflowId: list-menu
              onFailure:
                - name: stop
                  type: end
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({
        rules: { 'no-endless-workflow-calls': 'warn' },
      }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/workflows/1/steps/0/workflowId",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "The workflow \`list-menu\` never ends, because its first step starts it again: list-menu → list-orders → list-menu.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/no-endless-workflow-calls",
          "ruleId": "no-endless-workflow-calls",
          "severity": "warn",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/3/steps/0/workflowId",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "The workflow \`place-order\` never ends, because its first step starts it again: place-order → place-order.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/no-endless-workflow-calls",
          "ruleId": "no-endless-workflow-calls",
          "severity": "warn",
          "suggest": [],
        },
      ]
    `);
  });

  it('does not report a cycle that a step can end', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: 1.1.0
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
          - workflowId: list-all-pages
            steps:
              - stepId: list-page
                operationId: listMenuItems
                onSuccess:
                  - name: last-page
                    type: end
                    criteria:
                      - condition: $response.body#/page/hasNextPage == false
              - stepId: list-next-pages
                workflowId: list-all-pages
          - workflowId: wait-for-order
            steps:
              - stepId: get-order
                operationId: getOrderById
                onFailure:
                  - name: check-again
                    type: goto
                    workflowId: wait-for-order
          - workflowId: earn-points
            steps:
              - stepId: earn-points
                workflowId: $sourceDescriptions.loyalty.earn-points
          - workflowId: stop-after-timeout
            steps:
              - stepId: call-itself
                workflowId: stop-after-timeout
                timeout: 1000
          - workflowId: start-with-later-step
            steps:
              - stepId: call-itself
                workflowId: start-with-later-step
                dependsOn:
                  - create-order
              - stepId: create-order
                operationId: createOrder
                onSuccess:
                  - name: stop
                    type: end
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({
        rules: { 'no-endless-workflow-calls': 'warn' },
      }),
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });

  it('skips a `null` item of workflows and of steps', async () => {
    const document = parseYamlToDocument(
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
          - null
          - workflowId: list-menu
            steps:
              - null
              - stepId: list-menu-items
                operationId: listMenuItems
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({
        rules: { 'no-endless-workflow-calls': 'warn' },
      }),
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });
});

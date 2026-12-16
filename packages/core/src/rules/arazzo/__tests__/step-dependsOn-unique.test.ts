import { outdent } from 'outdent';

import { parseYamlToDocument, replaceSourceWithRef } from '../../../../__tests__/utils.js';
import { createConfig } from '../../../config/index.js';
import { lintDocument } from '../../../lint.js';
import { BaseResolver } from '../../../resolve.js';

describe('Arazzo step-dependsOn-unique', () => {
  it('should report a step that is listed more than once in dependsOn', async () => {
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
          - workflowId: browse-menu
            steps:
              - stepId: list-menu-items
                operationId: cafe-api.listMenuItems
          - workflowId: place-order
            steps:
              - stepId: create-order
                operationId: cafe-api.createOrder
              - stepId: get-order
                operationId: cafe-api.getOrderById
                dependsOn:
                  - create-order
                  - $workflows.browse-menu.steps.list-menu-items
                  - create-order
                  - $workflows.browse-menu.steps.list-menu-items
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({
        arazzo1_1Rules: { 'step-dependsOn-unique': 'error' },
      }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/workflows/1/steps/1/dependsOn/2",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "The step \`create-order\` must be listed only once in \`dependsOn\`.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/step-dependson-unique",
          "ruleId": "step-dependsOn-unique",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/1/steps/1/dependsOn/3",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "The step \`$workflows.browse-menu.steps.list-menu-items\` must be listed only once in \`dependsOn\`.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/step-dependson-unique",
          "ruleId": "step-dependsOn-unique",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should not report a dependsOn list without repeated steps', async () => {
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
              - stepId: list-menu-items
                operationId: cafe-api.listMenuItems
              - stepId: create-order
                operationId: cafe-api.createOrder
              - stepId: get-order
                operationId: cafe-api.getOrderById
                dependsOn:
                  - list-menu-items
                  - create-order
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({
        arazzo1_1Rules: { 'step-dependsOn-unique': 'error' },
      }),
    });

    expect(results).toEqual([]);
  });
});

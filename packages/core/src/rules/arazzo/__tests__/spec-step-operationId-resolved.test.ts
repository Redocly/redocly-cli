import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { outdent } from 'outdent';

import { parseYamlToDocument, replaceSourceWithRef } from '../../../../__tests__/utils.js';
import { createConfig } from '../../../config/index.js';
import { lintDocument } from '../../../lint.js';
import { BaseResolver } from '../../../resolve.js';

const resourcesDir = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../../../../../resources'
);
const fixturesDir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures');

describe('Arazzo spec-step-operationId-resolved', () => {
  it('reports the steps whose operationId does not resolve to an operation', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: '1.0.1'
        info:
          title: Cafe workflows
          version: 1.0.0
        sourceDescriptions:
          - name: cafe-api
            type: openapi
            url: cafe-split/cafe.yaml
        workflows:
          - workflowId: place-order
            steps:
              - stepId: list-menu-items
                operationId: listMenuItems
              - stepId: create-order
                operationId: $sourceDescriptions.cafe-api.createOrder
              - stepId: get-order
                operationId: cafe-api.getOrderById
              - stepId: unknown-operation
                operationId: brewCoffee
              - stepId: unknown-operation-in-source
                operationId: $sourceDescriptions.cafe-api.brewCoffee
              - stepId: unknown-source
                operationId: $sourceDescriptions.bakery-api.listMenuItems
      `,
      path.join(resourcesDir, 'arazzo.yaml')
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'spec-step-operationId-resolved': 'error' } }),
    });

    expect(replaceSourceWithRef(results, resourcesDir)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/3/operationId",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "The operation \`brewCoffee\` is not defined in any of the source descriptions.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/spec-step-operationid-resolved",
          "ruleId": "spec-step-operationId-resolved",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/4/operationId",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "The operation \`brewCoffee\` is not defined in the source description \`cafe-api\`.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/spec-step-operationid-resolved",
          "ruleId": "spec-step-operationId-resolved",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/5/operationId",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "The source description \`bakery-api\` is not defined in \`sourceDescriptions\`.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/spec-step-operationid-resolved",
          "ruleId": "spec-step-operationId-resolved",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('reports a plain operationId when several source descriptions can define it', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: '1.0.1'
        info:
          title: Cafe workflows
          version: 1.0.0
        sourceDescriptions:
          - name: cafe-api
            type: openapi
            url: cafe-split/cafe.yaml
          - name: cafe-bundled-api
            type: openapi
            url: cafe.yaml
        workflows:
          - workflowId: place-order
            steps:
              - stepId: list-menu-items
                operationId: listMenuItems
              - stepId: list-menu-items-from-one-source
                operationId: $sourceDescriptions.cafe-api.listMenuItems
              - stepId: get-order
                operationId: cafe-api.getOrderById
      `,
      path.join(resourcesDir, 'arazzo.yaml')
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'spec-step-operationId-resolved': 'error' } }),
    });

    expect(replaceSourceWithRef(results, resourcesDir)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/0/operationId",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "The operation \`listMenuItems\` must name its source description, because several are defined: cafe-api, cafe-bundled-api. Use \`$sourceDescriptions.<name>.listMenuItems\` to pick one.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/spec-step-operationid-resolved",
          "ruleId": "spec-step-operationId-resolved",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('does not report a plain operationId when the other source description has the arazzo type', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: '1.0.1'
        info:
          title: Cafe workflows
          version: 1.0.0
        sourceDescriptions:
          - name: cafe-api
            type: openapi
            url: cafe-split/cafe.yaml
          - name: museum-workflows
            type: arazzo
            url: museum-api.arazzo.yaml
        workflows:
          - workflowId: place-order
            steps:
              - stepId: list-menu-items
                operationId: listMenuItems
      `,
      path.join(resourcesDir, 'arazzo.yaml')
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'spec-step-operationId-resolved': 'error' } }),
    });

    expect(results).toEqual([]);
  });

  it('reads the type of a source description without a type from its file', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: '1.0.1'
        info:
          title: Cafe workflows
          version: 1.0.0
        sourceDescriptions:
          - name: cafe-api
            url: cafe-split/cafe.yaml
          - name: museum-workflows
            url: museum-api.arazzo.yaml
        workflows:
          - workflowId: place-order
            steps:
              - stepId: list-menu-items
                operationId: listMenuItems
              - stepId: unknown-operation
                operationId: brewCoffee
      `,
      path.join(resourcesDir, 'arazzo.yaml')
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'spec-step-operationId-resolved': 'error' } }),
    });

    expect(replaceSourceWithRef(results, resourcesDir)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/1/operationId",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "The operation \`brewCoffee\` is not defined in any of the source descriptions.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/spec-step-operationid-resolved",
          "ruleId": "spec-step-operationId-resolved",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('reports an operationId when the file of a source description without a type cannot define operations', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: '1.0.1'
        info:
          title: Cafe workflows
          version: 1.0.0
        sourceDescriptions:
          - name: cafe-overlay
            url: overlay.yaml
        workflows:
          - workflowId: place-order
            steps:
              - stepId: list-menu-items
                operationId: listMenuItems
      `,
      path.join(resourcesDir, 'arazzo.yaml')
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'spec-step-operationId-resolved': 'error' } }),
    });

    expect(results.map(({ message }) => message)).toEqual([
      'The operation `listMenuItems` is not defined in any of the source descriptions.',
    ]);
  });

  it('reports an operationId that an AsyncAPI source description does not define', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: '1.1.0'
        info:
          title: Cafe workflows
          version: 1.0.0
        sourceDescriptions:
          - name: kitchen-events
            type: asyncapi
            url: cafe-kitchen-events.yaml
          - name: account-events
            type: asyncapi
            url: cafe-account-events.yaml
          - name: loyalty-events
            type: asyncapi
            url: cafe-loyalty-events.yaml
          - name: delivery-events
            type: asyncapi
            url: cafe-delivery-events.yaml
        workflows:
          - workflowId: prepare-order
            steps:
              - stepId: start-preparation
                operationId: $sourceDescriptions.kitchen-events.startPreparation
                action: send
              - stepId: operation-id-from-a-trait
                operationId: $sourceDescriptions.kitchen-events.cancelPreparation
                action: send
              - stepId: operation-id-replaced-by-a-trait
                operationId: $sourceDescriptions.kitchen-events.stopPreparation
                action: send
              - stepId: operation-id-of-an-unused-trait
                operationId: $sourceDescriptions.kitchen-events.pausePreparation
                action: send
              - stepId: operation-of-a-referenced-channel
                operationId: $sourceDescriptions.kitchen-events.finishPreparation
                action: send
              - stepId: operation-of-a-reusable-channel
                operationId: $sourceDescriptions.kitchen-events.reportOrderProgress
                action: send
              - stepId: send-customer-signed-up
                operationId: $sourceDescriptions.account-events.sendCustomerSignedUp
                action: send
              - stepId: reusable-operation
                operationId: $sourceDescriptions.account-events.receiveCustomerSignedUp
                action: receive
              - stepId: operation-of-an-operations-map-in-another-file
                operationId: $sourceDescriptions.loyalty-events.sendPointsEarned
                action: send
              - stepId: operation-of-an-operations-map-in-components
                operationId: $sourceDescriptions.delivery-events.sendOrderDispatched
                action: send
      `,
      path.join(fixturesDir, 'arazzo.yaml')
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'spec-step-operationId-resolved': 'error' } }),
    });

    expect(replaceSourceWithRef(results, fixturesDir)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/2/operationId",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "The operation \`stopPreparation\` is not defined in the source description \`kitchen-events\`.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/spec-step-operationid-resolved",
          "ruleId": "spec-step-operationId-resolved",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/3/operationId",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "The operation \`pausePreparation\` is not defined in the source description \`kitchen-events\`.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/spec-step-operationid-resolved",
          "ruleId": "spec-step-operationId-resolved",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/5/operationId",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "The operation \`reportOrderProgress\` is not defined in the source description \`kitchen-events\`.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/spec-step-operationid-resolved",
          "ruleId": "spec-step-operationId-resolved",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/7/operationId",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "The operation \`receiveCustomerSignedUp\` is not defined in the source description \`account-events\`.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/spec-step-operationid-resolved",
          "ruleId": "spec-step-operationId-resolved",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('does not report when the source description cannot be loaded', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: '1.0.1'
        info:
          title: Cafe workflows
          version: 1.0.0
        sourceDescriptions:
          - name: cafe-api
            type: openapi
            url: missing-cafe.yaml
        workflows:
          - workflowId: place-order
            steps:
              - stepId: unknown-operation
                operationId: brewCoffee
      `,
      path.join(resourcesDir, 'arazzo.yaml')
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'spec-step-operationId-resolved': 'error' } }),
    });

    expect(results).toEqual([]);
  });

  it('does not load the source descriptions when the rule is off', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: '1.0.1'
        info:
          title: Cafe workflows
          version: 1.0.0
        sourceDescriptions:
          - name: cafe-api
            type: openapi
            url: cafe-split/cafe.yaml
        workflows:
          - workflowId: place-order
            steps:
              - stepId: list-menu-items
                operationId: listMenuItems
      `,
      path.join(resourcesDir, 'arazzo.yaml')
    );
    const externalRefResolver = new BaseResolver();

    await lintDocument({
      externalRefResolver,
      document,
      config: await createConfig({ rules: { 'spec-step-operationId-resolved': 'off' } }),
    });

    expect(externalRefResolver.getFiles()).toEqual(new Set());
  });
});

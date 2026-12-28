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

describe('Arazzo spec-step-workflowId-defined', () => {
  it('reports steps whose workflowId does not reference an existing workflow', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: '1.0.1'
        info:
          title: Cool API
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
          - workflowId: order-and-pay
            steps:
              - stepId: order
                workflowId: submit-order
              - stepId: pay
                workflowId: $sourceDescriptions.payments
              - stepId: review
                workflowId: $sourceDescriptions.cafe-api.review-order
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({
        rules: { 'spec-step-workflowId-defined': 'error' },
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
          "message": "The workflow \`submit-order\` is not defined in \`workflows\`.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/spec-step-workflowid-defined",
          "ruleId": "spec-step-workflowId-defined",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/1/steps/1/workflowId",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "The reference \`$sourceDescriptions.payments\` must have the form \`$sourceDescriptions.<name>.<workflowId>\`.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/spec-step-workflowid-defined",
          "ruleId": "spec-step-workflowId-defined",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/1/steps/2/workflowId",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "The source description \`cafe-api\` must have the \`arazzo\` type to contain workflows.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/spec-step-workflowid-defined",
          "ruleId": "spec-step-workflowId-defined",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('does not report steps that reference a workflow of the document or of an Arazzo source description', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: '1.0.1'
        info:
          title: Cool API
          version: 1.0.0
        sourceDescriptions:
          - name: cafe-api
            type: openapi
            url: openapi.yaml
          - name: payments
            type: arazzo
            url: payments.arazzo.yaml
        workflows:
          - workflowId: order-and-pay
            steps:
              - stepId: order
                workflowId: place-order
              - stepId: pay
                workflowId: $sourceDescriptions.payments.pay-for-order
          - workflowId: place-order
            steps:
              - stepId: create-order
                operationId: cafe-api.createOrder
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({
        rules: { 'spec-step-workflowId-defined': 'error' },
      }),
    });

    expect(results).toEqual([]);
  });

  it('loads only the source descriptions without a type, and reads their type', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: '1.0.1'
        info:
          title: Cafe workflows
          version: 1.0.0
        sourceDescriptions:
          - name: cafe-api
            url: cafe.yaml
          - name: museum-api
            type: openapi
            url: museum.yaml
        workflows:
          - workflowId: place-order
            steps:
              - stepId: pay
                workflowId: $sourceDescriptions.cafe-api.pay-for-order
      `,
      path.join(resourcesDir, 'arazzo.yaml')
    );
    const externalRefResolver = new BaseResolver();

    const results = await lintDocument({
      externalRefResolver,
      document,
      config: await createConfig({
        rules: { 'spec-step-workflowId-defined': 'error' },
      }),
    });

    expect(results.map(({ message }) => message)).toEqual([
      'The source description `cafe-api` must have the `arazzo` type to contain workflows.',
    ]);
    expect(externalRefResolver.getFiles()).toEqual(new Set([path.join(resourcesDir, 'cafe.yaml')]));
  });
});

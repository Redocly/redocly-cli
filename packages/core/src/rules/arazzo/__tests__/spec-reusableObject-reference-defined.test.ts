import { outdent } from 'outdent';

import { parseYamlToDocument, replaceSourceWithRef } from '../../../../__tests__/utils.js';
import { createConfig } from '../../../config/index.js';
import { lintDocument } from '../../../lint.js';
import { BaseResolver } from '../../../resolve.js';

describe('Arazzo spec-reusableObject-reference-defined', () => {
  it('should report a Reusable Object that does not link to a component of its list', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: 1.0.1
        info:
          title: Redocly Cafe workflows
          version: 1.0.0
        sourceDescriptions:
          - name: cafe-api
            type: openapi
            url: openapi.yaml
        workflows:
          - workflowId: place-order
            parameters:
              - reference: $components.parameters.api.key
            failureActions:
              - reference: $components.failureActions.start-over
            steps:
              - stepId: create-order
                operationId: createOrder
                onSuccess:
                  - reference: $components.successActions.check-order
                  - reference: $components.failureActions.retry-order
                  - reference: $components.successActions.notify
                onFailure:
                  - reference: $components.failureActions.retry-order
              - stepId: get-order
                operationId: getOrderById
                parameters:
                  - reference: $components.parameters.missing
                  - reference: $components.successActions.check-order
                  - reference: $steps.create-order.outputs.orderId
                  - reference: '$components.parameters.'
                  - reference: '{$components.parameters.api.key}'
        components:
          parameters:
            api.key:
              name: X-API-Key
              in: header
              value: secret
          successActions:
            check-order:
              name: check-order
              type: goto
              stepId: get-order
            notify:
              $ref: '#/x-missing/notify'
          failureActions:
            retry-order:
              name: retry-order
              type: retry
              retryAfter: 1
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'spec-reusableObject-reference-defined': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/0/onSuccess/1/reference",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "\`$components.failureActions.retry-order\` must reference a success action in \`components.successActions\`, in the form \`$components.successActions.<name>\`.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/spec-reusableobject-reference-defined",
          "ruleId": "spec-reusableObject-reference-defined",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/1/parameters/0/reference",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "The parameter \`missing\` is not defined in \`components.parameters\`.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/spec-reusableobject-reference-defined",
          "ruleId": "spec-reusableObject-reference-defined",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/1/parameters/1/reference",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "\`$components.successActions.check-order\` must reference a parameter in \`components.parameters\`, in the form \`$components.parameters.<name>\`.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/spec-reusableobject-reference-defined",
          "ruleId": "spec-reusableObject-reference-defined",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/1/parameters/2/reference",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "\`$steps.create-order.outputs.orderId\` must reference a parameter in \`components.parameters\`, in the form \`$components.parameters.<name>\`.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/spec-reusableobject-reference-defined",
          "ruleId": "spec-reusableObject-reference-defined",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/1/parameters/3/reference",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "\`$components.parameters.\` must reference a parameter in \`components.parameters\`, in the form \`$components.parameters.<name>\`.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/spec-reusableobject-reference-defined",
          "ruleId": "spec-reusableObject-reference-defined",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/0/failureActions/0/reference",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "The failure action \`start-over\` is not defined in \`components.failureActions\`.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/spec-reusableobject-reference-defined",
          "ruleId": "spec-reusableObject-reference-defined",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should report a success action parameter that does not link to a parameter component', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: 1.1.0
        info:
          title: Redocly Cafe workflows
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
                onSuccess:
                  - name: track-order
                    type: goto
                    workflowId: track-order
                    parameters:
                      - reference: $components.parameters.order-id
                      - reference: $components.parameters.missing
          - workflowId: track-order
            inputs:
              type: object
              properties:
                orderId:
                  type: string
            steps:
              - stepId: get-order
                operationId: getOrderById
        components:
          parameters:
            order-id:
              name: orderId
              value: $steps.create-order.outputs.orderId
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({
        arazzo1_1Rules: { 'spec-reusableObject-reference-defined': 'error' },
      }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/0/onSuccess/0/parameters/1/reference",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "The parameter \`missing\` is not defined in \`components.parameters\`.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/spec-reusableobject-reference-defined",
          "ruleId": "spec-reusableObject-reference-defined",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });
});

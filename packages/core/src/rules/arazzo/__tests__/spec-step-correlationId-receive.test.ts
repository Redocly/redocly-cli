import { outdent } from 'outdent';

import { parseYamlToDocument, replaceSourceWithRef } from '../../../../__tests__/utils.js';
import { createConfig } from '../../../config/index.js';
import { lintDocument } from '../../../lint.js';
import { BaseResolver } from '../../../resolve.js';

describe('Arazzo spec-step-correlationId-receive', () => {
  it('should report a correlationId in a step that does not receive a message', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: 1.1.0
        info:
          title: Redocly Cafe
          version: 1.0.0
        sourceDescriptions:
          - name: account-events
            type: asyncapi
            url: asyncapi.yaml
        workflows:
          - workflowId: welcome-new-customer
            steps:
              - stepId: send-signup
                operationId: $sourceDescriptions.account-events.sendCustomerSignedUp
                action: send
                correlationId: $inputs.email
              - stepId: await-signup
                operationId: $sourceDescriptions.account-events.receiveCustomerSignedUp
                correlationId: $inputs.email
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'spec-step-correlationId-receive': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/0/correlationId",
              "reportOnKey": true,
              "source": "arazzo.yaml",
            },
          ],
          "message": "The \`correlationId\` field applies only to a step with \`action: receive\`.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/spec-step-correlationid-receive",
          "ruleId": "spec-step-correlationId-receive",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/1/correlationId",
              "reportOnKey": true,
              "source": "arazzo.yaml",
            },
          ],
          "message": "The \`correlationId\` field applies only to a step with \`action: receive\`.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/spec-step-correlationid-receive",
          "ruleId": "spec-step-correlationId-receive",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should report a correlationId in a step that calls an OpenAPI operation or runs a workflow', async () => {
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
          - workflowId: create-order
            steps:
              - stepId: create-order
                operationId: $sourceDescriptions.cafe-api.createOrder
                action: receive
                correlationId: $inputs.email
          - workflowId: order-for-ada
            steps:
              - stepId: create-order
                workflowId: create-order
                correlationId: $inputs.email
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'spec-step-correlationId-receive': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/0/correlationId",
              "reportOnKey": true,
              "source": "arazzo.yaml",
            },
          ],
          "message": "The \`correlationId\` field applies only to AsyncAPI steps with \`action: receive\`. Remove it from a step that runs a workflow or calls an OpenAPI operation.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/spec-step-correlationid-receive",
          "ruleId": "spec-step-correlationId-receive",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/1/steps/0/correlationId",
              "reportOnKey": true,
              "source": "arazzo.yaml",
            },
          ],
          "message": "The \`correlationId\` field applies only to AsyncAPI steps with \`action: receive\`. Remove it from a step that runs a workflow or calls an OpenAPI operation.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/spec-step-correlationid-receive",
          "ruleId": "spec-step-correlationId-receive",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should not report a step of an Arazzo 1.0 description', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: 1.0.1
        info:
          title: Redocly Cafe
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
                correlationId: $inputs.email
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'spec-step-correlationId-receive': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });

  it('should not report a correlationId in a step with the receive action', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: 1.1.0
        info:
          title: Redocly Cafe
          version: 1.0.0
        sourceDescriptions:
          - name: account-events
            type: asyncapi
            url: asyncapi.yaml
        workflows:
          - workflowId: welcome-new-customer
            steps:
              - stepId: send-signup
                operationId: $sourceDescriptions.account-events.sendCustomerSignedUp
                action: send
              - stepId: await-signup
                channelPath: $sourceDescriptions.account-events#/channels/customerSignedUp
                action: receive
                correlationId: $inputs.email
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'spec-step-correlationId-receive': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });
});

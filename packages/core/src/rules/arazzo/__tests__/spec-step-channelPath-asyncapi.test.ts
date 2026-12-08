import { outdent } from 'outdent';

import { parseYamlToDocument, replaceSourceWithRef } from '../../../../__tests__/utils.js';
import { createConfig } from '../../../config/index.js';
import { lintDocument } from '../../../lint.js';
import { BaseResolver } from '../../../resolve.js';

describe('Arazzo spec-step-channelPath-asyncapi', () => {
  it('should report a channelPath that references a source description of another type', async () => {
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
          - name: loyalty
            type: arazzo
            url: loyalty.arazzo.yaml
          - name: account-events
            type: asyncapi
            url: asyncapi.yaml
        workflows:
          - workflowId: welcome-new-customer
            steps:
              - stepId: await-signup
                channelPath: '{$sourceDescriptions.cafe-api.url}#/channels/customerSignedUp'
                action: receive
              - stepId: await-points
                channelPath: $sourceDescriptions.loyalty#/channels/pointsEarned
                action: receive
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'spec-step-channelPath-asyncapi': 'error' } }),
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
          "message": "The \`channelPath\` must reference a channel of an \`asyncapi\` source description, but \`cafe-api\` has the \`openapi\` type.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/spec-step-channelpath-asyncapi",
          "ruleId": "spec-step-channelPath-asyncapi",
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
          "message": "The \`channelPath\` must reference a channel of an \`asyncapi\` source description, but \`loyalty\` has the \`arazzo\` type.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/spec-step-channelpath-asyncapi",
          "ruleId": "spec-step-channelPath-asyncapi",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should report a channelPath without a source description name when no source description can be AsyncAPI', async () => {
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
          - workflowId: welcome-new-customer
            steps:
              - stepId: await-signup
                channelPath: customerSignedUp
                action: receive
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'spec-step-channelPath-asyncapi': 'error' } }),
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
          "message": "The \`channelPath\` must reference a channel of an \`asyncapi\` source description, but \`sourceDescriptions\` defines none.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/spec-step-channelpath-asyncapi",
          "ruleId": "spec-step-channelPath-asyncapi",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should not report a channelPath that can reference an AsyncAPI source description', async () => {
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
          - name: account-events
            type: asyncapi
            url: asyncapi.yaml
          - name: untyped-events
            url: events.yaml
        workflows:
          - workflowId: welcome-new-customer
            steps:
              - stepId: await-signup
                channelPath: '{$sourceDescriptions.account-events.url}#/channels/customerSignedUp'
                action: receive
              - stepId: await-signup-short-form
                channelPath: $sourceDescriptions.account-events#/channels/customerSignedUp
                action: receive
              - stepId: await-signup-without-source-name
                channelPath: customerSignedUp
                action: receive
              - stepId: await-untyped-event
                channelPath: '{$sourceDescriptions.untyped-events.url}#/channels/customerSignedUp'
                action: receive
              - stepId: await-undefined-source-event
                channelPath: '{$sourceDescriptions.missing.url}#/channels/customerSignedUp'
                action: receive
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'spec-step-channelPath-asyncapi': 'error' } }),
    });

    expect(results).toEqual([]);
  });
});

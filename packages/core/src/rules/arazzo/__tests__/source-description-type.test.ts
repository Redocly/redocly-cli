import { outdent } from 'outdent';

import { parseYamlToDocument, replaceSourceWithRef } from '../../../../__tests__/utils.js';
import { createConfig } from '../../../config/index.js';
import { lintDocument } from '../../../lint.js';
import { BaseResolver } from '../../../resolve.js';

describe('Arazzo sourceDescription-type', () => {
  const document = parseYamlToDocument(
    outdent`
      arazzo: '1.0.1'
      info:
        title: Cool API
        version: 1.0.0
        description: A cool API
      sourceDescriptions:
        - name: museum-api
          type: openapi
          url: openapi.yaml
        - name: api
          type: none
          x-serverUrl: 'http://localhost/api'
      workflows:
        - workflowId: get-museum-hours
          description: This workflow demonstrates how to get the museum opening hours and buy tickets.
          parameters:
            - in: header
              name: Authorization
              value: Basic Og==
          steps:
            - stepId: get-museum-hours
              description: >-
                Get museum hours by resolving request details with getMuseumHours operationId from openapi.yaml description.
              operationId: museum-api.getMuseumHours
              successCriteria:
                - condition: $statusCode == 200
    `,
    'arazzo.yaml'
  );

  it('should report on sourceDescription with type `none`', async () => {
    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({
        rules: { 'sourceDescription-type': 'error' },
      }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/sourceDescriptions/1",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "The \`type\` property of the \`sourceDescription\` object must be either \`openapi\` or \`arazzo\`.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/sourcedescription-type",
          "ruleId": "sourceDescription-type",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should not report on sourceDescription with type `none`', async () => {
    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({
        rules: { 'sourceDescription-type': 'off' },
      }),
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });

  it('accepts asyncapi sourceDescription type in Arazzo 1.1', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: '1.1.0'
        info:
          title: Cool API
          version: 1.0.0
        sourceDescriptions:
          - name: museum-events
            type: asyncapi
            url: asyncapi.yaml
        workflows:
          - workflowId: events
            steps:
              - stepId: await
                channelPath: $sourceDescriptions.museum-events#/channels/eventCreated
                action: receive
                successCriteria:
                  - condition: $statusCode == 200
      `,
      'arazzo.yaml'
    );
    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'sourceDescription-type': 'error' } }),
    });
    expect(replaceSourceWithRef(results)).toEqual([]);
  });

  it('rejects asyncapi sourceDescription type in Arazzo 1.0', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: '1.0.1'
        info:
          title: Cool API
          version: 1.0.0
        sourceDescriptions:
          - name: museum-events
            type: asyncapi
            url: asyncapi.yaml
        workflows:
          - workflowId: events
            steps:
              - stepId: await
                operationId: museum-api.getEvents
                successCriteria:
                  - condition: $statusCode == 200
      `,
      'arazzo.yaml'
    );
    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ arazzo1Rules: { 'sourceDescription-type': 'error' } }),
    });
    expect(results).toHaveLength(1);
    expect(results[0].message).toEqual(
      'The `type` property of the `sourceDescription` object must be either `openapi` or `arazzo`.'
    );
  });

  it.each(['1.0.1', '1.1.0'])(
    'should not report a sourceDescription without a type in Arazzo %s',
    async (arazzoVersion) => {
      const document = parseYamlToDocument(
        outdent`
          arazzo: '${arazzoVersion}'
          info:
            title: Cafe workflows
            version: 1.0.0
          sourceDescriptions:
            - name: cafe-api
              url: cafe.yaml
              x-serverUrl: https://api.cafe.redocly.com
          workflows:
            - workflowId: list-menu
              steps:
                - stepId: list-menu-items
                  operationId: listMenuItems
        `,
        'arazzo.yaml'
      );
      const results = await lintDocument({
        externalRefResolver: new BaseResolver(),
        document,
        config: await createConfig({
          rules: { struct: 'error', 'sourceDescription-type': 'error' },
        }),
      });
      expect(results).toEqual([]);
    }
  );
});

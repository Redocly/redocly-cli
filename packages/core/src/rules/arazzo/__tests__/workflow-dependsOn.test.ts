import { outdent } from 'outdent';

import { parseYamlToDocument, replaceSourceWithRef } from '../../../../__tests__/utils.js';
import { createConfig } from '../../../config/index.js';
import { lintDocument } from '../../../lint.js';
import { BaseResolver } from '../../../resolve.js';

describe('Arazzo workflow-dependsOn', () => {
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
      workflows:
        - workflowId: get-museum-hours
          description: This workflow demonstrates how to get the museum opening hours and buy tickets.
          dependsOn:
            - get-museum-hours-2
            - get-museum-hours-3
            - get-museum-hours-2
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
        - workflowId: get-museum-hours-2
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
        - workflowId: get-museum-hours-3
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

  const documentWithNotExistingWorkflows = parseYamlToDocument(
    outdent`
    arazzo: 1.0.1
    info:
      title: Redocly Museum API Test Workflow
      description: >-
        Use the Museum API with Arazzo as an example of describing multi-step workflows.
        Built with love by Redocly.
      version: 1.0.0

    sourceDescriptions:
      - name: museum-api
        type: openapi
        url: ../openapi.yaml
      - name: tickets-from-museum-api
        type: arazzo
        url: museum-tickets.arazzo.yaml

    workflows:
      - workflowId: get-museum-hours
        dependsOn:
          - events-crud
          - events-crus
          - $sourceDescriptions.tickets-from-museum-apis.get-museum-tickets
        description: >-
          This workflow demonstrates how to get the museum opening hours and buy tickets.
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
            outputs:
              schedule: $response.body
          - stepId: buy-ticket
            description: >-
              Buy a ticket for the museum by calling an external workflow from another Arazzo file.
            workflowId: $sourceDescriptions.tickets-from-museum-api.get-museum-tickets
            outputs:
              ticketId: $outputs.ticketId
      - workflowId: events-crud
        description: >-
          This workflow demonstrates how to list, create, update, and delete special events at the museum.
        parameters:
          - in: header
            name: Authorization
            value: Basic Og==
        steps:
          - stepId: list-events
            description: >-
              Request the list of events.
            operationPath: $sourceDescriptions.museum-api#/paths/~1special-events/get
            outputs:
              events: $response.body
    `,
    'arazzo.yaml'
  );

  it('should report on dependsOn unique violation', async () => {
    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({
        rules: { 'workflow-dependsOn': 'error' },
      }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/workflows/0/dependsOn",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "Every workflow in dependsOn must be unique.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/workflow-dependson",
          "ruleId": "workflow-dependsOn",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should not report on dependsOn unique violation', async () => {
    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({
        rules: { 'workflow-dependsOn': 'off' },
      }),
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });

  it('should not report when different workflows depend on the same workflow', async () => {
    const documentWithSharedDependency = parseYamlToDocument(
      outdent`
        arazzo: 1.0.1
        info:
          title: Cool API
          version: 1.0.0
        sourceDescriptions:
          - name: museum-api
            type: openapi
            url: openapi.yaml
        workflows:
          - workflowId: auth
            steps:
              - stepId: login
                operationId: museum-api.login
          - workflowId: a
            dependsOn:
              - auth
            steps:
              - stepId: get-museum-hours
                operationId: museum-api.getMuseumHours
          - workflowId: b
            dependsOn:
              - auth
            steps:
              - stepId: get-museum-hours
                operationId: museum-api.getMuseumHours
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document: documentWithSharedDependency,
      config: await createConfig({
        rules: { 'workflow-dependsOn': 'error' },
      }),
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });

  it('should report on not existing workflows in dependsOn', async () => {
    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document: documentWithNotExistingWorkflows,
      config: await createConfig({
        rules: { 'workflow-dependsOn': 'error' },
      }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/workflows/0/dependsOn/1",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "Workflow events-crus must be defined in workflows.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/workflow-dependson",
          "ruleId": "workflow-dependsOn",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/0/dependsOn/2",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "SourceDescription tickets-from-museum-apis must be defined in sourceDescriptions.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/workflow-dependson",
          "ruleId": "workflow-dependsOn",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should leave a `null` item of sourceDescriptions to the struct rule', async () => {
    const documentWithNullSourceDescription = parseYamlToDocument(
      outdent`
        arazzo: '1.0.1'
        info:
          title: Redocly Cafe ordering workflows
          version: 1.0.0
        sourceDescriptions:
          - null
          - name: cafe-api
            type: openapi
            url: cafe.yaml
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
      document: documentWithNullSourceDescription,
      config: await createConfig({
        rules: { struct: 'error', 'workflow-dependsOn': 'error' },
      }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "from": undefined,
          "location": [
            {
              "pointer": "#/sourceDescriptions/0",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "Expected type \`ArazzoSourceDescription\` (object) but got \`null\`",
          "ruleId": "struct",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should leave a `null` item of workflows and of dependsOn to the struct rule', async () => {
    const documentWithNullWorkflow = parseYamlToDocument(
      outdent`
        arazzo: '1.0.1'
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
            dependsOn:
              - null
              - place-order
            steps:
              - stepId: list-menu-items
                operationId: listMenuItems
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document: documentWithNullWorkflow,
      config: await createConfig({
        rules: { struct: 'error', 'workflow-dependsOn': 'error' },
      }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "from": undefined,
          "location": [
            {
              "pointer": "#/workflows/0",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "Expected type \`Workflow\` (object) but got \`null\`",
          "ruleId": "struct",
          "severity": "error",
          "suggest": [],
        },
        {
          "from": undefined,
          "location": [
            {
              "pointer": "#/workflows/1/dependsOn/0",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "Expected type \`string\` but got \`null\`.",
          "ruleId": "struct",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/1/dependsOn/1",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "Workflow place-order must be defined in workflows.",
          "reference": "https://redocly.com/docs/cli/rules/arazzo/workflow-dependson",
          "ruleId": "workflow-dependsOn",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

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
        rules: { 'workflow-dependsOn': 'error' },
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
          "reference": "https://redocly.com/docs/cli/rules/arazzo/workflow-dependson",
          "ruleId": "workflow-dependsOn",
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
          "reference": "https://redocly.com/docs/cli/rules/arazzo/workflow-dependson",
          "ruleId": "workflow-dependsOn",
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
        rules: { 'workflow-dependsOn': 'error' },
      }),
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });
});

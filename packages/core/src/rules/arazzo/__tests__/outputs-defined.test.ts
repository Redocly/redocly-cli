import { outdent } from 'outdent';

import { parseYamlToDocument, replaceSourceWithRef } from '../../../../__tests__/utils.js';
import { createConfig } from '../../../config/index.js';
import { lintDocument } from '../../../lint.js';
import { BaseResolver } from '../../../resolve.js';

describe('Arazzo outputs-defined', () => {
  it('should report on undefined outputs in parameters', async () => {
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
            steps:
              - stepId: get-museum-hours
                operationId: museum-api.getMuseumHours
                parameters:
                  - in: header
                    name: Secret
                    value: Basic Og==
                  - in: header
                    name: Something
                    value: $steps.get-museum-hours.outputs.not-defined-output-used-in-parameters
                  - reference: $components.parameters.notify
                    value: $workflows.get-museum-hours.outputs.not-defined-output-used-in-parameters
                successCriteria:
                  - condition: $statusCode == 200
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'outputs-defined': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/0/parameters/1/value",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "Step "get-museum-hours" referenced in runtime expression "$steps.get-museum-hours.outputs.not-defined-output-used-in-parameters" is not defined or has no outputs.",
          "ruleId": "outputs-defined",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/0/parameters/2/value",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "Workflow "get-museum-hours" referenced in runtime expression "$workflows.get-museum-hours.outputs.not-defined-output-used-in-parameters" is not defined or has no outputs.",
          "ruleId": "outputs-defined",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should report on undefined outputs in success and failure action parameters', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: '1.1.0'
        info:
          title: Redocly Cafe
          version: 1.0.0
        sourceDescriptions:
          - name: cafe-api
            type: openapi
            url: cafe.yaml
        workflows:
          - workflowId: place-order
            steps:
              - stepId: create-order
                operationId: cafe-api.createOrder
                successCriteria:
                  - condition: $statusCode == 201
                outputs:
                  orderId: $response.body#/id
                onSuccess:
                  - name: load-order
                    type: goto
                    workflowId: load-order
                    parameters:
                      - name: orderId
                        value: $steps.create-order.outputs.not-defined-output
                onFailure:
                  - name: load-order
                    type: goto
                    workflowId: load-order
                    parameters:
                      - name: orderId
                        value: $steps.create-order.outputs.orderId
          - workflowId: load-order
            inputs:
              type: object
              properties:
                orderId:
                  type: string
            steps:
              - stepId: get-order
                operationId: cafe-api.getOrderById
                parameters:
                  - in: path
                    name: orderId
                    value: $inputs.orderId
                successCriteria:
                  - condition: $statusCode == 200
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'outputs-defined': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/0/onSuccess/0/parameters/0/value",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "Output key "not-defined-output" is not defined in step "create-order". Available outputs: [ orderId ].",
          "ruleId": "outputs-defined",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should report on undefined outputs in requestBody', async () => {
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
            steps:
              - stepId: get-museum-hours
                operationId: museum-api.postMuseumHours
                requestBody:
                  contentType: application/json
                  payload:
                    name: 'Mermaid Treasure Identification and Analysis'
                    broken: $steps.buy-ticket.outputs.broken-in-payload
                    listItems:
                      - $steps.buy-ticket.outputs.broken-in-list-items
                    parent:
                      nestedChild:
                        moreNestedChild: $steps.buy-ticket.outputs.broken-in-more-nested-child
                successCriteria:
                  - condition: $statusCode == 200
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'outputs-defined': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/0/requestBody/payload/broken",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "Step "buy-ticket" referenced in runtime expression "$steps.buy-ticket.outputs.broken-in-payload" is not defined or has no outputs.",
          "ruleId": "outputs-defined",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/0/requestBody/payload/listItems/0",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "Step "buy-ticket" referenced in runtime expression "$steps.buy-ticket.outputs.broken-in-list-items" is not defined or has no outputs.",
          "ruleId": "outputs-defined",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/0/requestBody/payload/parent/nestedChild/moreNestedChild",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "Step "buy-ticket" referenced in runtime expression "$steps.buy-ticket.outputs.broken-in-more-nested-child" is not defined or has no outputs.",
          "ruleId": "outputs-defined",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should report on undefined outputs in criteria', async () => {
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
            steps:
              - stepId: get-museum-hours
                operationId: museum-api.getMuseumHours
                onFailure:
                  - name: failure-action-1
                    type: end
                    criteria:
                      - condition: $statusCode == $steps.get-museum-hours.outputs.broken-in-simple-failure-criteria
                      - context: $response.body
                        condition: $[?@.name == $steps.get-museum-hours.outputs.broken-in-jsonpath-failure-criteria]
                        type: jsonpath
                      - context: $response.body
                        condition: $.name == $steps.get-museum-hours.outputs.broken-in-xpath-failure-criteria
                        type: xpath
                onSuccess:
                  - name: success-action-1
                    type: end
                    criteria:
                      - condition: $statusCode == $steps.get-museum-hours.outputs.broken-in-simple-success-criteria
                      - context: $response.body
                        condition: $[?@.name == $steps.get-museum-hours.outputs.broken-in-jsonpath-success-criteria]
                        type: jsonpath
                      - context: $response.body
                        condition: $.name == $steps.get-museum-hours.outputs.broken-in-xpath-success-criteria
                        type: xpath
                successCriteria:
                  - condition: $statusCode == $steps.get-museum-hours.outputs.broken-in-simple-success-criteria
                  - context: $response.body
                    condition: $[?@.name == $steps.get-museum-hours.outputs.broken-in-jsonpath-success-criteria]
                    type: jsonpath
                  - context: $response.body
                    condition: $.name == $steps.get-museum-hours.outputs.broken-in-xpath-success-criteria
                    type: xpath
                  - condition: $statusCode == 200
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'outputs-defined': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/0/successCriteria/0/",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "Step "get-museum-hours" referenced in runtime expression "$steps.get-museum-hours.outputs.broken-in-simple-success-criteria" is not defined or has no outputs.",
          "ruleId": "outputs-defined",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/0/successCriteria/1/",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "Step "get-museum-hours" referenced in runtime expression "$steps.get-museum-hours.outputs.broken-in-jsonpath-success-criteria" is not defined or has no outputs.",
          "ruleId": "outputs-defined",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/0/successCriteria/2/",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "Step "get-museum-hours" referenced in runtime expression "$steps.get-museum-hours.outputs.broken-in-xpath-success-criteria" is not defined or has no outputs.",
          "ruleId": "outputs-defined",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/0/onSuccess/0/criteria/0/",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "Step "get-museum-hours" referenced in runtime expression "$steps.get-museum-hours.outputs.broken-in-simple-success-criteria" is not defined or has no outputs.",
          "ruleId": "outputs-defined",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/0/onSuccess/0/criteria/1/",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "Step "get-museum-hours" referenced in runtime expression "$steps.get-museum-hours.outputs.broken-in-jsonpath-success-criteria" is not defined or has no outputs.",
          "ruleId": "outputs-defined",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/0/onSuccess/0/criteria/2/",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "Step "get-museum-hours" referenced in runtime expression "$steps.get-museum-hours.outputs.broken-in-xpath-success-criteria" is not defined or has no outputs.",
          "ruleId": "outputs-defined",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/0/onFailure/0/criteria/0/",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "Step "get-museum-hours" referenced in runtime expression "$steps.get-museum-hours.outputs.broken-in-simple-failure-criteria" is not defined or has no outputs.",
          "ruleId": "outputs-defined",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/0/onFailure/0/criteria/1/",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "Step "get-museum-hours" referenced in runtime expression "$steps.get-museum-hours.outputs.broken-in-jsonpath-failure-criteria" is not defined or has no outputs.",
          "ruleId": "outputs-defined",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/0/onFailure/0/criteria/2/",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "Step "get-museum-hours" referenced in runtime expression "$steps.get-museum-hours.outputs.broken-in-xpath-failure-criteria" is not defined or has no outputs.",
          "ruleId": "outputs-defined",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should report on undefined outputs in outputs', async () => {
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
            steps:
              - stepId: get-museum-hours
                operationId: museum-api.getMuseumHours
                outputs:
                  brokenFromStep: $steps.buy-ticket.outputs.broken-in-outputs
                  brokenFromWorkflow: $workflows.get-museum-hours.outputs.broken-in-outputs
            outputs:
              brokenFromStep: $steps.buy-ticket.outputs.broken-in-outputs
              brokenFromWorkflow: $workflows.get-museum-hours.outputs.broken-in-outputs

      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'outputs-defined': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/workflows/0/outputs/brokenFromStep",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "Step "buy-ticket" referenced in runtime expression "$steps.buy-ticket.outputs.broken-in-outputs" is not defined or has no outputs.",
          "ruleId": "outputs-defined",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/0/outputs/brokenFromWorkflow",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "Output key "broken-in-outputs" is not defined in workflow "get-museum-hours". Available outputs: [ brokenFromStep, brokenFromWorkflow ].",
          "ruleId": "outputs-defined",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/0/outputs/brokenFromStep",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "Step "buy-ticket" referenced in runtime expression "$steps.buy-ticket.outputs.broken-in-outputs" is not defined or has no outputs.",
          "ruleId": "outputs-defined",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/0/outputs/brokenFromWorkflow",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "Output key "broken-in-outputs" is not defined in workflow "get-museum-hours". Available outputs: [ brokenFromStep, brokenFromWorkflow ].",
          "ruleId": "outputs-defined",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should report on undefined outputs in extendedSecurity', async () => {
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
            steps:
              - stepId: get-museum-hours
                operationId: museum-api.getMuseumHours
                x-security:
                  - scheme:
                      type: http
                      scheme: basic
                    values:
                      username: $steps.get-museum-hours.outputs.broken-in-username
                      password: $workflows.get-museum-hours.outputs.broken-in-password
                successCriteria:
                  - condition: $statusCode == 200
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'outputs-defined': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/0/x-security/0/values/username",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "Step "get-museum-hours" referenced in runtime expression "$steps.get-museum-hours.outputs.broken-in-username" is not defined or has no outputs.",
          "ruleId": "outputs-defined",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/0/x-security/0/values/password",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "Workflow "get-museum-hours" referenced in runtime expression "$workflows.get-museum-hours.outputs.broken-in-password" is not defined or has no outputs.",
          "ruleId": "outputs-defined",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should report on undefined outputs in extendedOperation', async () => {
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
            steps:
              - stepId: get-museum-hours
                operationId: museum-api.getMuseumHours
                x-operation:
                  url: $steps.get-museum-hours.outputs.broken-in-url
                  method: post
                successCriteria:
                  - condition: $statusCode == 200
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'outputs-defined': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/0/x-operation/url",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "Step "get-museum-hours" referenced in runtime expression "$steps.get-museum-hours.outputs.broken-in-url" is not defined or has no outputs.",
          "ruleId": "outputs-defined",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should report on undefined outputs in step', async () => {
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
            steps:
              - stepId: get-museum-hours
                operationId: museum-api.getMuseumHours
                outputs:
                  broken: $steps.buy-ticket.outputs.broken-in-outputs
                  brokenFromWorkflow: $workflows.get-museum-hours.outputs.broken-in-outputs
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'outputs-defined': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/0/outputs/broken",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "Step "buy-ticket" referenced in runtime expression "$steps.buy-ticket.outputs.broken-in-outputs" is not defined or has no outputs.",
          "ruleId": "outputs-defined",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/0/outputs/brokenFromWorkflow",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "Workflow "get-museum-hours" referenced in runtime expression "$workflows.get-museum-hours.outputs.broken-in-outputs" is not defined or has no outputs.",
          "ruleId": "outputs-defined",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should report on undefined outputs in workflow', async () => {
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
            steps:
              - stepId: get-museum-hours
                operationId: museum-api.getMuseumHours
            outputs:
              broken: $steps.buy-ticket.outputs.broken-in-outputs
              brokenFromWorkflow: $workflows.get-museum-hours.outputs.broken-in-outputs
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'outputs-defined': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/workflows/0/outputs/broken",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "Step "buy-ticket" referenced in runtime expression "$steps.buy-ticket.outputs.broken-in-outputs" is not defined or has no outputs.",
          "ruleId": "outputs-defined",
          "severity": "error",
          "suggest": [],
        },
        {
          "location": [
            {
              "pointer": "#/workflows/0/outputs/brokenFromWorkflow",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "Output key "broken-in-outputs" is not defined in workflow "get-museum-hours". Available outputs: [ broken, brokenFromWorkflow ].",
          "ruleId": "outputs-defined",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should NOT report errors for nested property access when top-level key is defined', async () => {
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
          - workflowId: events-crud
            steps:
              - stepId: list-events
                operationId: museum-api.listEvents
                outputs:
                  events: $response.body
              - stepId: create-event
                operationId: museum-api.createEvent
                requestBody:
                  contentType: application/json
                  payload:
                    dates:
                      - $steps.list-events.outputs.events.0.dates.0
                      - $steps.list-events.outputs.events.0.dates.1
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'outputs-defined': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });

  it('should NOT report errors for direct array index access on outputs', async () => {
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
          - workflowId: events-crud
            steps:
              - stepId: list-events
                operationId: museum-api.listEvents
                outputs:
                  events: $response.body
              - stepId: create-event
                operationId: museum-api.createEvent
                parameters:
                  - in: query
                    name: eventId
                    value: $steps.list-events.outputs.events.0
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'outputs-defined': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });

  it('should NOT report errors for JSON Pointer syntax with # delimiter', async () => {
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
          - workflowId: replacements
            steps:
              - stepId: first-step
                operationId: museum-api.getSpecialEvent
                outputs:
                  event: $response.body
              - stepId: second-step
                operationId: museum-api.buyMuseumTickets
                requestBody:
                  contentType: application/json
                  payload: $steps.first-step.outputs.event
                  replacements:
                    - target: /location
                      value: $steps.first-step.outputs.event#/name
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'outputs-defined': 'error' } }),
    });

    // Should have no errors because 'event' is defined, and '#/name' is JSON Pointer access
    expect(replaceSourceWithRef(results)).toEqual([]);
  });

  it('should report error when output key before JSON Pointer is not defined', async () => {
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
          - workflowId: replacements
            steps:
              - stepId: first-step
                operationId: museum-api.getSpecialEvent
                outputs:
                  event: $response.body
              - stepId: second-step
                operationId: museum-api.buyMuseumTickets
                requestBody:
                  contentType: application/json
                  payload:
                    value: $steps.first-step.outputs.notDefined#/name
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'outputs-defined': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/1/requestBody/payload/value",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "Output key "notDefined" is not defined in step "first-step". Available outputs: [ event ].",
          "ruleId": "outputs-defined",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should check step outputs within the workflow when two workflows share a stepId', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: '1.0.1'
        info:
          title: Redocly Cafe
          version: 1.0.0
        sourceDescriptions:
          - name: cafe-api
            type: openapi
            url: cafe.yaml
        workflows:
          - workflowId: list-menu
            steps:
              - stepId: list-menu-items
                operationId: cafe-api.listMenuItems
                outputs:
                  hasNextPage: $response.body#/page/hasNextPage
            outputs:
              hasNextPage: $steps.list-menu-items.outputs.hasNextPage
          - workflowId: get-menu-cursor
            steps:
              - stepId: list-menu-items
                operationId: cafe-api.listMenuItems
                outputs:
                  endCursor: $response.body#/page/endCursor
            outputs:
              endCursor: $steps.list-menu-items.outputs.endCursor
              hasNextPage: $steps.list-menu-items.outputs.hasNextPage
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'outputs-defined': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/workflows/1/outputs/hasNextPage",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "Output key "hasNextPage" is not defined in step "list-menu-items". Available outputs: [ endCursor ].",
          "ruleId": "outputs-defined",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should check a reusable action against the steps of every workflow', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: '1.0.1'
        info:
          title: Redocly Cafe
          version: 1.0.0
        sourceDescriptions:
          - name: cafe-api
            type: openapi
            url: cafe.yaml
        workflows:
          - workflowId: list-menu
            steps:
              - stepId: list-menu-items
                operationId: cafe-api.listMenuItems
                onSuccess:
                  - reference: $components.successActions.end-on-last-page
                outputs:
                  hasNextPage: $response.body#/page/hasNextPage
                  limit: $response.body#/page/limit
          - workflowId: get-menu-cursor
            steps:
              - stepId: list-menu-items
                operationId: cafe-api.listMenuItems
                outputs:
                  endCursor: $response.body#/page/endCursor
                  limit: $response.body#/page/limit
        components:
          successActions:
            end-on-last-page:
              name: end-on-last-page
              type: end
              criteria:
                - condition: $steps.list-menu-items.outputs.hasNextPage == false
                - condition: $steps.list-menu-items.outputs.total == 0
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'outputs-defined': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/components/successActions/end-on-last-page/criteria/1/",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "Output key "total" is not defined in step "list-menu-items". Available outputs: [ hasNextPage, limit, endCursor ].",
          "ruleId": "outputs-defined",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should NOT report a step that two workflows share through $ref', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: '1.0.1'
        info:
          title: Redocly Cafe
          version: 1.0.0
        sourceDescriptions:
          - name: cafe-api
            type: openapi
            url: cafe.yaml
        workflows:
          - workflowId: list-menu
            steps:
              - stepId: list-menu-items
                operationId: cafe-api.listMenuItems
                outputs:
                  hasNextPage: $response.body#/page/hasNextPage
            outputs:
              hasNextPage: $steps.list-menu-items.outputs.hasNextPage
          - workflowId: list-menu-again
            steps:
              - $ref: '#/workflows/0/steps/0'
            outputs:
              hasNextPage: $steps.list-menu-items.outputs.hasNextPage
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'outputs-defined': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });

  it('should report a step that does not exist in the context of a criterion', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: '1.0.1'
        info:
          title: Redocly Cafe
          version: 1.0.0
        sourceDescriptions:
          - name: cafe-api
            type: openapi
            url: cafe.yaml
        workflows:
          - workflowId: create-and-get-order
            steps:
              - stepId: create-order
                operationId: cafe-api.createOrder
                outputs:
                  order: $response.body
              - stepId: get-order
                operationId: cafe-api.getOrderById
                successCriteria:
                  - context: $steps.create-order.outputs.order
                    condition: $.id
                    type: jsonpath
                  - context: $steps.missing-step.outputs.order
                    condition: $.id
                    type: jsonpath
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'outputs-defined': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/workflows/0/steps/1/successCriteria/1/",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "Step "missing-step" referenced in runtime expression "$steps.missing-step.outputs.order" is not defined or has no outputs.",
          "ruleId": "outputs-defined",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('should NOT report a defined output followed by punctuation or named with a dot', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: '1.0.1'
        info:
          title: Redocly Cafe
          version: 1.0.0
        sourceDescriptions:
          - name: cafe-api
            type: openapi
            url: cafe.yaml
        workflows:
          - workflowId: create-and-get-order
            steps:
              - stepId: create-order
                operationId: cafe-api.createOrder
                outputs:
                  orderId: $response.body#/id
                  order.status: $response.body#/status
              - stepId: get-order
                operationId: cafe-api.getOrderById
                parameters:
                  - name: orderId
                    in: path
                    value: $steps.create-order.outputs.orderId
                successCriteria:
                  - condition: $steps.create-order.outputs.orderId==$response.body#/id
                  - condition: ($steps.create-order.outputs.order.status == 'placed') && $statusCode == 200
                  - context: $response.body
                    condition: $[?(@.id == $steps.create-order.outputs.orderId)]
                    type: jsonpath
            outputs:
              summary: 'Order "$steps.create-order.outputs.orderId", status $steps.create-order.outputs.order.status.'
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'outputs-defined': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });

  it('should name the whole output path when no output matches a name with a dot', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: '1.0.1'
        info:
          title: Redocly Cafe
          version: 1.0.0
        sourceDescriptions:
          - name: cafe-api
            type: openapi
            url: cafe.yaml
        workflows:
          - workflowId: create-order
            steps:
              - stepId: create-order
                operationId: cafe-api.createOrder
                outputs:
                  orderId: $response.body#/id
                  order.status: $response.body#/status
            outputs:
              state: $steps.create-order.outputs.order.state
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { 'outputs-defined': 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "location": [
            {
              "pointer": "#/workflows/0/outputs/state",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "Output key "order.state" is not defined in step "create-order". Available outputs: [ orderId, order.status ].",
          "ruleId": "outputs-defined",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });
});

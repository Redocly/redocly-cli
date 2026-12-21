import { outdent } from 'outdent';

import { parseYamlToDocument, replaceSourceWithRef } from '../../__tests__/utils.js';
import { createConfig } from '../config/index.js';
import { lintDocument } from '../lint.js';
import { BaseResolver } from '../resolve.js';

describe('Arazzo 1.1 lint', () => {
  it('lints a document using the new 1.1 constructs without struct errors', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: '1.1.0'
        $self: https://cafe.cloud.redocly.com/workflows/cafe.arazzo.yaml
        info:
          title: Cafe workflows
          version: 1.0.0
        sourceDescriptions:
          - name: cafe-api
            type: openapi
            url: cafe.yaml
          - name: account-events
            type: asyncapi
            url: asyncapi3.yaml
        workflows:
          - workflowId: place-order
            inputs:
              type: object
              properties:
                customerName:
                  type: string
            steps:
              - stepId: find-beverage
                operationId: cafe-api.listMenuItems
                parameters:
                  - in: querystring
                    name: query
                    value: 'filter=category:beverage&limit=5'
                successCriteria:
                  - context: $response.body
                    condition: $.items[?(@.category == 'beverage')]
                    type:
                      type: jsonpath
                      version: rfc9535
                outputs:
                  beverageId:
                    context: $response.body
                    selector: $.items[0].id
                    type: jsonpath
              - stepId: create-order
                operationId: cafe-api.createOrder
                dependsOn:
                  - find-beverage
                requestBody:
                  payload:
                    customerName: ''
                    orderItems:
                      - menuItemId: ''
                        quantity: 1
                  replacements:
                    - target: /orderItems/0/menuItemId
                      targetSelectorType: jsonpointer
                      value: $steps.find-beverage.outputs.beverageId
                    - target: $.customerName
                      targetSelectorType:
                        type: jsonpath
                        version: rfc9535
                      value:
                        context: $inputs
                        selector: $.customerName
                        type: jsonpath
                successCriteria:
                  - condition: $statusCode == 201
                outputs:
                  orderId: $response.body#/id
                onSuccess:
                  - name: notify-customer
                    type: goto
                    workflowId: notify-customer
                    parameters:
                      - name: orderId
                        value: $steps.create-order.outputs.orderId
          - workflowId: notify-customer
            inputs:
              type: object
              properties:
                orderId:
                  type: string
            steps:
              - stepId: load-order
                operationId: cafe-api.getOrderById
                parameters:
                  - in: path
                    name: orderId
                    value: $inputs.orderId
                successCriteria:
                  - condition: $statusCode == 200
          - workflowId: await-user-signup
            inputs:
              type: object
              properties:
                email:
                  type: string
            steps:
              - stepId: await-signup
                channelPath: $sourceDescriptions.account-events#/channels/userSignedup
                action: receive
                correlationId: $inputs.email
                timeout: 5000
                successCriteria:
                  - condition: $statusCode == 200
                outputs:
                  email:
                    context: $message.payload
                    selector: /email
                    type:
                      type: jsonpointer
                      version: rfc6901
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { struct: 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });

  it('accepts an xpath Expression Type Object in a criterion', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: '1.1.0'
        info:
          title: Cafe workflows
          version: 1.0.0
        sourceDescriptions:
          - name: cafe-api
            type: openapi
            url: cafe.yaml
        workflows:
          - workflowId: get-order-feed
            steps:
              - stepId: read-feed
                operationId: cafe-api.getOrderById
                successCriteria:
                  - context: $response.body
                    condition: '/order/status'
                    type:
                      type: xpath
                      version: xpath-31
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { struct: 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });

  it('reports action parameters with `in` or without a `workflowId`', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: '1.1.0'
        info:
          title: Cafe workflows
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
                onSuccess:
                  - name: notify-customer
                    type: goto
                    workflowId: notify-customer
                    parameters:
                      - name: orderId
                        in: path
                        value: $response.body#/id
                onFailure:
                  - name: retry-order
                    type: retry
                    retryLimit: 1
                    parameters:
                      - name: orderId
                        value: $response.body#/id
          - workflowId: notify-customer
            inputs:
              type: object
              properties:
                orderId:
                  type: string
            steps:
              - stepId: load-order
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
      config: await createConfig({ rules: { struct: 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "from": undefined,
          "location": [
            {
              "pointer": "#/workflows/0/steps/0/onSuccess/0/parameters/0/in",
              "reportOnKey": true,
              "source": "arazzo.yaml",
            },
          ],
          "message": "Property \`in\` is not expected here.",
          "ruleId": "struct",
          "severity": "error",
          "suggest": [],
        },
        {
          "from": undefined,
          "location": [
            {
              "pointer": "#/workflows/0/steps/0/onFailure/0",
              "reportOnKey": true,
              "source": "arazzo.yaml",
            },
          ],
          "message": "The field \`workflowId\` must be present on this level.",
          "ruleId": "struct",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('reports 1.1-only fields as unknown in a 1.0.1 document', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: '1.0.1'
        $self: https://cafe.cloud.redocly.com/workflows/cafe.arazzo.yaml
        info:
          title: Cafe workflows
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
                action: send
                successCriteria:
                  - condition: $statusCode == 201
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { struct: 'error' } }),
    });

    const messages = results.map((r) => r.message);
    expect(messages).toContain(`Property \`$self\` is not expected here.`);
    expect(messages).toContain(`Property \`action\` is not expected here.`);
  });

  it('reports a $self with a fragment identifier', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: '1.1.0'
        $self: https://cafe.cloud.redocly.com/workflows/cafe.arazzo.yaml#/workflows/place-order
        info:
          title: Cafe workflows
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
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { struct: 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "from": undefined,
          "location": [
            {
              "pointer": "#/$self",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "The \`$self\` field must not contain a fragment identifier (the part that starts with \`#\`).",
          "ruleId": "struct",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('applies plugin typeExtension to arazzo1_1 documents without crashing', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: '1.1.0'
        info:
          title: Cafe workflows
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
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({
        plugins: [
          {
            id: 'test-arazzo1_1-type-extension',
            typeExtension: {
              arazzo1: (types) => types,
            },
          },
        ],
        rules: { struct: 'error' },
      }),
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });

  it('reports invalid enum values for 1.1 fields', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: '1.1.0'
        info:
          title: Cafe workflows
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
                action: deliver
                successCriteria:
                  - context: $response.body
                    condition: $.id
                    type:
                      type: jsonpath
                      version: xpath-30
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { struct: 'error' } }),
    });

    const messages = results.map((r) => r.message);
    expect(messages).toContain('`action` can be one of the following only: "send", "receive".');
    expect(messages).toContain(
      '`version` can be one of the following only: "rfc9535", "draft-goessner-dispatch-jsonpath-00".'
    );
  });

  it('reports a channelPath step without an action', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: '1.1.0'
        info:
          title: Cafe workflows
          version: 1.0.0
        sourceDescriptions:
          - name: account-events
            type: asyncapi
            url: asyncapi3.yaml
        workflows:
          - workflowId: await-signup
            steps:
              - stepId: await-signup-event
                channelPath: $sourceDescriptions.account-events#/channels/userSignedup
              - stepId: send-welcome-event
                operationId: $sourceDescriptions.account-events.sendWelcome
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { struct: 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "from": undefined,
          "location": [
            {
              "pointer": "#/workflows/0/steps/0",
              "reportOnKey": true,
              "source": "arazzo.yaml",
            },
          ],
          "message": "The field \`action\` must be present on this level.",
          "ruleId": "struct",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('reports an unknown Expression Type Object type instead of assuming xpath', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: '1.1.0'
        info:
          title: Cafe workflows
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
                  - context: $response.body
                    condition: $.id
                    type:
                      type: jspath
                      version: rfc9535
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { struct: 'error' } }),
    });

    const messages = results.map((r) => r.message);
    expect(messages).toContain(
      '`type` can be one of the following only: "jsonpath", "xpath", "jsonpointer".'
    );
  });

  it('accepts a Selector Object as a requestBody replacement value', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: '1.1.0'
        info:
          title: Cafe workflows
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
                requestBody:
                  payload:
                    customerName: ''
                  replacements:
                    - target: $.customerName
                      value:
                        context: $inputs
                        selector: $.customerName
                        type: jsonpath
                successCriteria:
                  - condition: $statusCode == 201
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { struct: 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });

  it('reports a malformed Selector Object used as a requestBody replacement value', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: '1.1.0'
        info:
          title: Cafe workflows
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
                requestBody:
                  payload:
                    customerName: ''
                  replacements:
                    - target: $.customerName
                      value:
                        selector: $.customerName
                successCriteria:
                  - condition: $statusCode == 201
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { struct: 'error' } }),
    });

    const messages = results.map((r) => r.message);
    expect(messages).toContain('The field `context` must be present on this level.');
    expect(messages).toContain('The field `type` must be present on this level.');
  });

  it('reports an invalid Selector Object used as a step or an action parameter value', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: '1.1.0'
        info:
          title: Cafe workflows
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
                parameters:
                  - name: limit
                    in: query
                    value:
                      context: $response.body
                      selector: $.limit
                      type: css
                  - name: filter
                    in: query
                    value:
                      selector: '#main'
                      attribute: href
                successCriteria:
                  - condition: $statusCode == 200
                onSuccess:
                  - name: place-order
                    type: goto
                    workflowId: place-order
                    parameters:
                      - name: limit
                        value:
                          context: $response.body
                          selector: $.limit
                          type: css
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { struct: 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toMatchInlineSnapshot(`
      [
        {
          "from": undefined,
          "location": [
            {
              "pointer": "#/workflows/0/steps/0/parameters/0/value/type",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "\`type\` can be one of the following only: "jsonpath", "xpath", "jsonpointer".",
          "ruleId": "struct",
          "severity": "error",
          "suggest": [],
        },
        {
          "from": undefined,
          "location": [
            {
              "pointer": "#/workflows/0/steps/0/onSuccess/0/parameters/0/value/type",
              "reportOnKey": false,
              "source": "arazzo.yaml",
            },
          ],
          "message": "\`type\` can be one of the following only: "jsonpath", "xpath", "jsonpointer".",
          "ruleId": "struct",
          "severity": "error",
          "suggest": [],
        },
      ]
    `);
  });

  it('accepts a constant object as a requestBody replacement value', async () => {
    const document = parseYamlToDocument(
      outdent`
        arazzo: '1.1.0'
        info:
          title: Cafe workflows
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
                requestBody:
                  payload:
                    address: ''
                  replacements:
                    - target: $.address
                      value:
                        street: Main St
                        city: Springfield
                successCriteria:
                  - condition: $statusCode == 201
      `,
      'arazzo.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { struct: 'error' } }),
    });

    expect(replaceSourceWithRef(results)).toEqual([]);
  });
});

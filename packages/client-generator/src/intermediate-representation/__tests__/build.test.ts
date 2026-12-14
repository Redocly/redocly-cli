import { logger, makeDocumentFromString } from '@redocly/openapi-core';
import { outdent } from 'outdent';

import { findingListener } from '../../findings.js';
import type { GenerateClientFinding } from '../../types.js';
import { buildApiModel } from '../build.js';
import type { ApiModel, ResponseBodyModel, SchemaModel } from '../model.js';
import { sseFromResponses } from '../response.js';

/** The model of a description, and what the builder reported on the way. */
async function build(
  description: string
): Promise<{ model: ApiModel; findings: GenerateClientFinding[] }> {
  const findings: GenerateClientFinding[] = [];
  const model = await findingListener.run(
    (finding) => findings.push(finding),
    () => buildApiModel(makeDocumentFromString(description, 'cafe.yaml'))
  );
  return { model, findings };
}

beforeEach(() => {
  // A finding is also logged as a warning.
  vi.spyOn(logger, 'warn').mockImplementation(() => {});
});

describe('buildApiModel: info and servers', () => {
  it('reads the title, the version, and the description of the API', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
        description: Order coffee and desserts.
    `);

    expect(model).toMatchObject({
      title: 'Redocly Cafe',
      version: '1.0.0',
      description: 'Order coffee and desserts.',
    });
  });

  it('reads the servers with their variables', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      servers:
        - url: https://{region}.cafe.redocly.com
          description: Production
          variables:
            region:
              default: eu
              description: The region of the cafe.
        - url: https://sandbox.cafe.redocly.com
    `);

    expect(model.servers).toMatchInlineSnapshot(`
      [
        {
          "description": "Production",
          "url": "https://{region}.cafe.redocly.com",
          "variables": [
            {
              "default": "eu",
              "description": "The region of the cafe.",
              "name": "region",
            },
          ],
        },
        {
          "description": undefined,
          "url": "https://sandbox.cafe.redocly.com",
          "variables": [],
        },
      ]
    `);
  });

  it('fills the variables of the first server URL with their defaults', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      servers:
        - url: https://{region}.cafe.redocly.com/{version}
          variables:
            region:
              default: eu
            version:
              default: v2
        - url: https://sandbox.cafe.redocly.com
    `);

    expect(model.serverUrl).toBe('https://eu.cafe.redocly.com/v2');
  });

  it('leaves a variable that the server does not declare in the server URL', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      servers:
        - url: https://cafe.redocly.com/{basePath}
    `);

    expect(model.serverUrl).toBe('https://cafe.redocly.com/{basePath}');
  });

  it('has an empty server URL when the description has no servers', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
    `);

    expect(model.serverUrl).toBe('');
  });
});

describe('buildApiModel: operations', () => {
  it('names an operation by its operationId', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /menu:
          get:
            operationId: listMenuItems
            responses:
              '204':
                description: No content.
    `);

    expect(model.services[0].operations[0].name).toBe('listMenuItems');
  });

  it('names an operation without an operationId by its method and path', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /menu-items/{menu_item_id}:
          delete:
            responses:
              '204':
                description: No content.
    `);

    expect(model.services[0].operations[0].name).toBe('deleteMenuItemsMenuItemId');
  });

  it('names an operation of the root path by its method', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /:
          get:
            responses:
              '204':
                description: No content.
    `);

    expect(model.services[0].operations[0].name).toBe('get');
  });

  it('adds a number to a name it makes when an operationId already takes that name', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /menu:
          get:
            responses:
              '204':
                description: No content.
        /menu-items:
          get:
            operationId: getMenu
            responses:
              '204':
                description: No content.
    `);

    expect(model.services[0].operations.map((operation) => operation.name)).toEqual([
      'getMenu2',
      'getMenu',
    ]);
  });

  it('lists the operations of a path in one order, whatever their order in the description', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /orders:
          patch:
            responses:
              '204':
                description: No content.
          head:
            responses:
              '204':
                description: No content.
          options:
            responses:
              '204':
                description: No content.
          delete:
            responses:
              '204':
                description: No content.
          post:
            responses:
              '204':
                description: No content.
          put:
            responses:
              '204':
                description: No content.
          get:
            responses:
              '204':
                description: No content.
    `);

    expect(model.services[0].operations.map((operation) => operation.method)).toEqual([
      'get',
      'put',
      'post',
      'delete',
      'options',
      'head',
      'patch',
    ]);
  });

  it('keeps the summary and the description of an operation', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /orders:
          get:
            summary: List orders
            description: Returns the orders of the cafe.
            responses:
              '204':
                description: No content.
    `);

    expect(model.services[0].operations[0]).toMatchObject({
      summary: 'List orders',
      description: 'Returns the orders of the cafe.',
    });
  });

  it('keeps the tags of an operation', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /orders:
          get:
            tags:
              - Orders
              - Staff
            responses:
              '204':
                description: No content.
          post:
            responses:
              '204':
                description: No content.
    `);

    expect(model.services[0].operations.map((operation) => operation.tags)).toEqual([
      ['Orders', 'Staff'],
      [],
    ]);
  });

  it('keeps the x-redoclyPagination extension of an operation', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /orders:
          get:
            x-redoclyPagination:
              style: cursor
              cursorParam: after
            responses:
              '204':
                description: No content.
    `);

    expect(model.services[0].operations[0].paginationExtension).toEqual({
      style: 'cursor',
      cursorParam: 'after',
    });
  });

  it('leaves out an operation whose method the client cannot send', async () => {
    const { model } = await build(outdent`
      openapi: 3.2.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /orders:
          get:
            operationId: listOrders
            responses:
              '204':
                description: No content.
          trace:
            operationId: traceOrders
            responses:
              '204':
                description: No content.
          query:
            operationId: queryOrders
            responses:
              '204':
                description: No content.
          additionalOperations:
            COPY:
              operationId: copyOrders
              responses:
                '204':
                  description: No content.
    `);

    expect(model.services[0].operations.map((operation) => operation.name)).toEqual(['listOrders']);
  });

  it('reports an operation that it leaves out', async () => {
    const { findings } = await build(outdent`
      openapi: 3.2.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /orders:
          trace:
            operationId: traceOrders
            responses:
              '204':
                description: No content.
          additionalOperations:
            COPY:
              responses:
                '204':
                  description: No content.
    `);

    expect(findings).toMatchInlineSnapshot(`
      [
        {
          "kind": "operation-skipped",
          "message": "skipped TRACE /orders — the generated client cannot send TRACE requests.",
          "operations": [
            "traceOrders",
          ],
        },
        {
          "kind": "operation-skipped",
          "message": "skipped COPY /orders — the generated client cannot send COPY requests.",
          "operations": [],
        },
      ]
    `);
  });

  it('leaves out the operations of a callback', async () => {
    const { model } = await build(outdent`
      openapi: 3.2.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /orders:
          post:
            operationId: createOrder
            responses:
              '204':
                description: No content.
            callbacks:
              orderReady:
                '{$request.body#/callbackUrl}':
                  post:
                    operationId: notifyOrderReady
                    parameters:
                      - name: filter
                        in: querystring
                        schema:
                          type: string
                    responses:
                      '204':
                        description: No content.
    `);

    expect(model.services[0].operations.map((operation) => operation.name)).toEqual([
      'createOrder',
    ]);
  });

  it('leaves out the operations of a webhook', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      webhooks:
        orderCancelled:
          post:
            operationId: notifyOrderCancelled
            responses:
              '204':
                description: No content.
    `);

    expect(model.services[0].operations).toEqual([]);
  });
});

describe('buildApiModel: parameters', () => {
  it('puts each parameter in the list of its location', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /orders/{orderId}:
          get:
            parameters:
              - name: session
                in: cookie
              - name: X-Request-Id
                in: header
              - name: limit
                in: query
              - name: orderId
                in: path
                required: true
            responses:
              '204':
                description: No content.
    `);

    const [{ pathParams, queryParams, headerParams, cookieParams }] = model.services[0].operations;
    expect({
      pathParams: pathParams.map((parameter) => parameter.name),
      queryParams: queryParams.map((parameter) => parameter.name),
      headerParams: headerParams.map((parameter) => parameter.name),
      cookieParams: cookieParams.map((parameter) => parameter.name),
    }).toEqual({
      pathParams: ['orderId'],
      queryParams: ['limit'],
      headerParams: ['X-Request-Id'],
      cookieParams: ['session'],
    });
  });

  it('builds a parameter with its schema, its description, and whether it is required', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /orders:
          get:
            parameters:
              - name: X-Request-Id
                in: header
                required: true
                description: The ID of the request.
                schema:
                  type: string
              - name: X-Trace
                in: header
            responses:
              '204':
                description: No content.
    `);

    expect(model.services[0].operations[0].headerParams).toMatchInlineSnapshot(`
      [
        {
          "description": "The ID of the request.",
          "in": "header",
          "name": "X-Request-Id",
          "required": true,
          "schema": {
            "description": undefined,
            "kind": "scalar",
            "scalar": "string",
          },
        },
        {
          "description": undefined,
          "in": "header",
          "name": "X-Trace",
          "required": false,
          "schema": {
            "kind": "unknown",
          },
        },
      ]
    `);
  });

  it('resolves a $ref to a parameter', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /orders/{orderId}:
          get:
            parameters:
              - $ref: '#/components/parameters/OrderId'
            responses:
              '204':
                description: No content.
      components:
        parameters:
          OrderId:
            name: orderId
            in: path
            required: true
            schema:
              $ref: '#/components/schemas/OrderId'
        schemas:
          OrderId:
            type: string
    `);

    expect(model.services[0].operations[0].pathParams).toEqual([
      { name: 'orderId', in: 'path', required: true, schema: { kind: 'ref', name: 'OrderId' } },
    ]);
  });

  it('gives the parameters of a path item to each of its operations, and to no other path', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /orders/{orderId}:
          parameters:
            - name: orderId
              in: path
              required: true
          get:
            operationId: getOrder
            responses:
              '204':
                description: No content.
          delete:
            operationId: deleteOrder
            responses:
              '204':
                description: No content.
        /menu:
          get:
            operationId: listMenuItems
            responses:
              '204':
                description: No content.
    `);

    const pathParameters = model.services[0].operations.map(({ name, pathParams }) => [
      name,
      pathParams.map((parameter) => parameter.name),
    ]);
    expect(pathParameters).toEqual([
      ['getOrder', ['orderId']],
      ['deleteOrder', ['orderId']],
      ['listMenuItems', []],
    ]);
  });

  it('lets an operation replace a parameter of its path item', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /orders:
          parameters:
            - name: limit
              in: query
              description: The page size of the path item.
            - name: after
              in: query
          get:
            parameters:
              - name: limit
                in: query
                description: The page size of the operation.
            responses:
              '204':
                description: No content.
    `);

    const parameters = model.services[0].operations[0].queryParams.map(({ name, description }) => ({
      name,
      description,
    }));
    expect(parameters).toEqual([
      { name: 'limit', description: 'The page size of the operation.' },
      { name: 'after', description: undefined },
    ]);
  });

  it('takes no parameter from a callback of the operation', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /orders:
          post:
            parameters:
              - name: tableId
                in: query
            responses:
              '204':
                description: No content.
            callbacks:
              orderReady:
                '{$request.body#/callbackUrl}':
                  parameters:
                    - name: signature
                      in: header
                    - name: attempt
                      in: query
                  post:
                    parameters:
                      - name: orderId
                        in: query
                    responses:
                      '204':
                        description: No content.
    `);

    const [{ queryParams, headerParams }] = model.services[0].operations;
    expect({
      queryParams: queryParams.map((parameter) => parameter.name),
      headerParams: headerParams.map((parameter) => parameter.name),
    }).toEqual({ queryParams: ['tableId'], headerParams: [] });
  });

  it('keeps the style, explode, and allowReserved of a query parameter', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /orders:
          get:
            parameters:
              - name: filter
                in: query
                style: deepObject
                explode: true
                allowReserved: true
            responses:
              '204':
                description: No content.
    `);

    expect(model.services[0].operations[0].queryParams[0]).toMatchObject({
      style: 'deepObject',
      explode: true,
      allowReserved: true,
    });
  });

  it('keeps only a query style that the client implements', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /orders:
          get:
            parameters:
              - name: status
                in: query
                style: form
              - name: tags
                in: query
                style: spaceDelimited
              - name: ids
                in: query
                style: pipeDelimited
              - name: filter
                in: query
                style: deepObject
              - name: sort
                in: query
                style: simple
            responses:
              '204':
                description: No content.
    `);

    expect(model.services[0].operations[0].queryParams.map((parameter) => parameter.style)).toEqual(
      ['form', 'spaceDelimited', 'pipeDelimited', 'deepObject', undefined]
    );
  });

  it('keeps no style of a parameter outside the query', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /orders:
          get:
            parameters:
              - name: X-Fields
                in: header
                style: simple
                explode: true
            responses:
              '204':
                description: No content.
    `);

    expect(model.services[0].operations[0].headerParams[0]).toEqual({
      name: 'X-Fields',
      in: 'header',
      required: false,
      schema: { kind: 'unknown' },
    });
  });

  it('marks the schema of a deprecated parameter as deprecated', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /orders:
          get:
            parameters:
              - name: limit
                in: query
                deprecated: true
                schema:
                  type: integer
                  maximum: 100
            responses:
              '204':
                description: No content.
    `);

    expect(model.services[0].operations[0].queryParams[0].schema).toEqual({
      kind: 'scalar',
      scalar: 'integer',
      metadata: { maximum: 100, deprecated: true },
    });
  });

  it('marks the $ref schema of a deprecated parameter as deprecated', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /orders:
          get:
            parameters:
              - name: status
                in: query
                deprecated: true
                schema:
                  $ref: '#/components/schemas/OrderStatus'
            responses:
              '204':
                description: No content.
      components:
        schemas:
          OrderStatus:
            type: string
    `);

    expect(model.services[0].operations[0].queryParams[0].schema).toEqual({
      kind: 'ref',
      name: 'OrderStatus',
      metadata: { deprecated: true },
    });
  });

  it('fails on a querystring parameter, which the client cannot send', async () => {
    const description = outdent`
      openapi: 3.2.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /orders:
          get:
            operationId: listOrders
            parameters:
              - name: filter
                in: querystring
                schema:
                  type: string
            responses:
              '204':
                description: No content.
    `;

    await expect(build(description)).rejects.toThrowErrorMatchingInlineSnapshot(
      `[NotSupportedError: Unsupported parameter location "querystring" for filter in GET /orders]`
    );
  });
});

describe('buildApiModel: request body', () => {
  it('takes the request body in the content type the client prefers', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /orders:
          post:
            operationId: jsonFirst
            requestBody:
              content:
                application/xml: {}
                multipart/form-data: {}
                application/json: {}
            responses:
              '204':
                description: No content.
        /menu:
          post:
            operationId: mergePatchSecond
            requestBody:
              content:
                application/x-www-form-urlencoded: {}
                application/merge-patch+json: {}
            responses:
              '204':
                description: No content.
        /order-items:
          post:
            operationId: formThird
            requestBody:
              content:
                multipart/form-data: {}
                application/x-www-form-urlencoded: {}
            responses:
              '204':
                description: No content.
        /menu-item-images:
          post:
            operationId: multipartFourth
            requestBody:
              content:
                text/csv: {}
                multipart/form-data: {}
            responses:
              '204':
                description: No content.
        /revenue:
          post:
            operationId: firstDeclaredLast
            requestBody:
              content:
                text/csv: {}
                application/xml: {}
            responses:
              '204':
                description: No content.
    `);

    const contentTypes = model.services[0].operations.map(({ name, requestBody }) => [
      name,
      requestBody?.contentType,
    ]);
    expect(contentTypes).toEqual([
      ['jsonFirst', 'application/json'],
      ['mergePatchSecond', 'application/merge-patch+json'],
      ['formThird', 'application/x-www-form-urlencoded'],
      ['multipartFourth', 'multipart/form-data'],
      ['firstDeclaredLast', 'text/csv'],
    ]);
  });

  it('builds the request body with its schema, its description, and whether it is required', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /orders:
          post:
            requestBody:
              required: true
              description: The order to place.
              content:
                application/json:
                  schema:
                    $ref: '#/components/schemas/Order'
            responses:
              '204':
                description: No content.
      components:
        schemas:
          Order:
            type: object
    `);

    expect(model.services[0].operations[0].requestBody).toEqual({
      contentType: 'application/json',
      schema: { kind: 'ref', name: 'Order' },
      required: true,
      description: 'The order to place.',
    });
  });

  it('gives the unknown type to a request body without a schema', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /orders:
          post:
            requestBody:
              content:
                application/json: {}
            responses:
              '204':
                description: No content.
    `);

    expect(model.services[0].operations[0].requestBody).toEqual({
      contentType: 'application/json',
      schema: { kind: 'unknown' },
      required: false,
    });
  });

  it('has no request body when the operation declares none', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /orders:
          get:
            responses:
              '204':
                description: No content.
    `);

    expect(model.services[0].operations[0].requestBody).toBeUndefined();
  });
});

describe('buildApiModel: responses', () => {
  it('returns the response with an exact 2xx code before 2XX and default', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /orders:
          get:
            responses:
              default:
                description: Any other response.
                content:
                  application/json: {}
              2XX:
                description: Any success.
                content:
                  application/json: {}
              '201':
                description: The order was created.
                content:
                  application/json: {}
    `);

    expect(model.services[0].operations[0].successResponses).toEqual([
      { contentType: 'application/json', schema: { kind: 'unknown' }, status: 201 },
    ]);
  });

  it('returns the 2XX response before default', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /orders:
          get:
            responses:
              default:
                description: Any other response.
                content:
                  application/json: {}
              2XX:
                description: Any success.
                content:
                  application/json: {}
    `);

    expect(model.services[0].operations[0].successResponses).toEqual([
      { contentType: 'application/json', schema: { kind: 'unknown' }, status: '2XX' },
    ]);
  });

  it('returns the default response when the operation declares no 2xx response', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /orders:
          get:
            responses:
              default:
                description: Any response.
                content:
                  application/json: {}
              '404':
                description: The order was not found.
                content:
                  application/json: {}
    `);

    const [{ successResponses, errorResponses }] = model.services[0].operations;
    expect({
      success: successResponses.map((response) => response.status),
      errors: errorResponses.map((response) => response.status),
    }).toEqual({ success: ['default'], errors: [404] });
  });

  it('returns no response when the operation declares neither a 2xx nor a default one', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /orders:
          get:
            responses:
              '301':
                description: The orders moved.
                content:
                  application/json: {}
    `);

    const [{ successResponses, errorResponses }] = model.services[0].operations;
    expect({ successResponses, errorResponses }).toEqual({
      successResponses: [],
      errorResponses: [],
    });
  });

  it('throws the 4xx and the 5xx responses', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /orders:
          get:
            responses:
              '404':
                description: The order was not found.
                content:
                  application/json: {}
              '503':
                description: The cafe is closed.
                content:
                  application/json: {}
              4XX:
                description: Any client error.
                content:
                  application/json: {}
              5XX:
                description: Any server error.
                content:
                  application/json: {}
    `);

    expect(model.services[0].operations[0].errorResponses.map((error) => error.status)).toEqual([
      404,
      503,
      '4XX',
      '5XX',
    ]);
  });

  it('throws the default response when another response is the success', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /orders:
          get:
            responses:
              '200':
                description: The orders.
                content:
                  application/json: {}
              default:
                description: Any other response.
                content:
                  application/problem+json: {}
    `);

    expect(model.services[0].operations[0].errorResponses).toEqual([
      { contentType: 'application/problem+json', schema: { kind: 'unknown' }, status: 'default' },
    ]);
  });

  it('builds one body for each media type of a response', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /orders:
          get:
            responses:
              '200':
                description: The orders.
                content:
                  application/json:
                    schema:
                      $ref: '#/components/schemas/OrderList'
                  text/csv:
                    schema:
                      type: string
              '400':
                description: The request is not valid.
                content:
                  application/json:
                    schema:
                      type: string
                  application/problem+json:
                    schema:
                      $ref: '#/components/schemas/Problem'
      components:
        schemas:
          OrderList:
            type: array
          Problem:
            type: object
    `);

    const [{ successResponses, errorResponses }] = model.services[0].operations;
    expect({ successResponses, errorResponses }).toEqual({
      successResponses: [
        {
          contentType: 'application/json',
          schema: { kind: 'ref', name: 'OrderList' },
          status: 200,
        },
        { contentType: 'text/csv', schema: { kind: 'scalar', scalar: 'string' }, status: 200 },
      ],
      errorResponses: [
        {
          contentType: 'application/json',
          schema: { kind: 'scalar', scalar: 'string' },
          status: 400,
        },
        {
          contentType: 'application/problem+json',
          schema: { kind: 'ref', name: 'Problem' },
          status: 400,
        },
      ],
    });
  });

  it('builds no body for a response without content', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /orders/{orderId}:
          delete:
            responses:
              '204':
                description: The order was deleted.
              '404':
                description: The order was not found.
    `);

    const [{ successResponses, errorResponses }] = model.services[0].operations;
    expect({ successResponses, errorResponses }).toEqual({
      successResponses: [],
      errorResponses: [],
    });
  });

  it('follows a $ref from one response to another, down to the schema', async () => {
    const { model } = await build(outdent`
      openapi: 3.2.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /orders:
          get:
            responses:
              '200':
                $ref: '#/components/responses/Orders'
      components:
        responses:
          Orders:
            $ref: '#/components/responses/OrderList'
          OrderList:
            description: The orders.
            content:
              application/json:
                $ref: '#/components/mediaTypes/OrderList'
        mediaTypes:
          OrderList:
            schema:
              $ref: '#/components/schemas/OrderList'
        schemas:
          OrderList:
            type: array
    `);

    expect(model.services[0].operations[0].successResponses).toEqual([
      { contentType: 'application/json', schema: { kind: 'ref', name: 'OrderList' }, status: 200 },
    ]);
  });

  it('builds the headers of the success response, with lowercase names', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /orders:
          get:
            responses:
              '200':
                description: The orders.
                headers:
                  X-Total-Count:
                    required: true
                    schema:
                      type: integer
                  X-Next-Cursor:
                    schema:
                      type: string
    `);

    expect(model.services[0].operations[0].successResponseHeaders).toEqual([
      { name: 'x-total-count', schema: { kind: 'scalar', scalar: 'integer' }, required: true },
      { name: 'x-next-cursor', schema: { kind: 'scalar', scalar: 'string' } },
    ]);
  });

  it('resolves a $ref to a header, and the $ref of its schema', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /orders:
          get:
            responses:
              '200':
                description: The orders.
                headers:
                  Link:
                    $ref: '#/components/headers/Link'
      components:
        headers:
          Link:
            schema:
              $ref: '#/components/schemas/LinkHeader'
        schemas:
          LinkHeader:
            type: string
            pattern: ^<.+>
    `);

    expect(model.services[0].operations[0].successResponseHeaders).toEqual([
      {
        name: 'link',
        schema: { kind: 'scalar', scalar: 'string', metadata: { pattern: '^<.+>' } },
      },
    ]);
  });

  it('takes no headers from an error response', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /orders:
          get:
            responses:
              '200':
                description: The orders.
              '429':
                description: Too many requests.
                headers:
                  Retry-After:
                    schema:
                      type: integer
    `);

    expect(model.services[0].operations[0].successResponseHeaders).toBeUndefined();
  });

  it('keeps the item schema of an event stream, and says how to read its events', async () => {
    const { model } = await build(outdent`
      openapi: 3.2.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /orders/events:
          get:
            responses:
              '200':
                description: The order events.
                content:
                  text/event-stream:
                    itemSchema:
                      $ref: '#/components/schemas/OrderEvent'
      components:
        schemas:
          OrderEvent:
            type: object
    `);

    const [{ successResponses, sse }] = model.services[0].operations;
    expect({ successResponses, sse }).toEqual({
      successResponses: [
        {
          contentType: 'text/event-stream',
          schema: { kind: 'unknown' },
          status: 200,
          itemSchema: { kind: 'ref', name: 'OrderEvent' },
        },
      ],
      sse: { eventSchema: { kind: 'ref', name: 'OrderEvent' }, dataKind: 'json' },
    });
  });

  it('builds the unknown type for an item schema of false', async () => {
    const { model } = await build(outdent`
      openapi: 3.2.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /orders/events:
          get:
            responses:
              '200':
                description: The order events.
                content:
                  text/event-stream:
                    itemSchema: false
    `);

    expect(model.services[0].operations[0].successResponses[0].itemSchema).toEqual({
      kind: 'unknown',
    });
  });

  it('describes no event stream for an operation that returns JSON', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /orders:
          get:
            responses:
              '200':
                description: The orders.
                content:
                  application/json:
                    schema:
                      type: string
    `);

    expect(model.services[0].operations[0].sse).toBeUndefined();
  });
});

describe('sseFromResponses', () => {
  const eventStream = (body: Partial<ResponseBodyModel>): ResponseBodyModel => ({
    contentType: 'text/event-stream',
    schema: { kind: 'unknown' },
    status: 200,
    ...body,
  });
  const order: SchemaModel = { kind: 'ref', name: 'Order' };
  const text: SchemaModel = { kind: 'scalar', scalar: 'string' };

  it('finds the event stream by its media type, whatever the case and the parameters', () => {
    const response = eventStream({ contentType: 'Text/Event-Stream; charset=utf-8' });

    expect(sseFromResponses([response])).toEqual({ dataKind: 'text' });
  });

  it('takes the item schema before the response schema', () => {
    const response = eventStream({ schema: text, itemSchema: order });

    expect(sseFromResponses([response])).toEqual({ eventSchema: order, dataKind: 'json' });
  });

  it('takes the response schema when the item schema has no type', () => {
    const response = eventStream({ schema: order, itemSchema: { kind: 'unknown' } });

    expect(sseFromResponses([response])).toEqual({ eventSchema: order, dataKind: 'json' });
  });

  it.each<[SchemaModel['kind'], 'json' | 'text']>([
    ['object', 'json'],
    ['ref', 'json'],
    ['array', 'json'],
    ['record', 'json'],
    ['union', 'json'],
    ['intersection', 'json'],
    ['scalar', 'text'],
    ['literal', 'text'],
    ['enum', 'text'],
    ['null', 'text'],
  ])('reads the events of a stream of %s as %s', (kind, dataKind) => {
    // Only the kind of the schema decides, so the rest of the schema is left out.
    const schema = { kind } as SchemaModel;

    expect(sseFromResponses([eventStream({ schema })])?.dataKind).toBe(dataKind);
  });
});

describe('buildApiModel: schemas', () => {
  it('builds a scalar for each primitive type', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          Name:
            type: string
          Price:
            type: number
          Quantity:
            type: integer
          InStock:
            type: boolean
    `);

    expect(model.schemas.map((named) => named.schema)).toEqual([
      { kind: 'scalar', scalar: 'string' },
      { kind: 'scalar', scalar: 'number' },
      { kind: 'scalar', scalar: 'integer' },
      { kind: 'scalar', scalar: 'boolean' },
    ]);
  });

  it('builds the null type', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          Nothing:
            type: 'null'
    `);

    expect(model.schemas[0].schema).toEqual({ kind: 'null' });
  });

  it('gives the unknown type to a schema without a type', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          Anything: {}
    `);

    expect(model.schemas[0].schema).toEqual({ kind: 'unknown' });
  });

  it('keeps the description of a schema', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          Tags:
            type: array
            description: The tags of a menu item.
    `);

    expect(model.schemas[0]).toEqual({
      name: 'Tags',
      description: 'The tags of a menu item.',
      schema: {
        kind: 'array',
        items: { kind: 'unknown' },
        description: 'The tags of a menu item.',
      },
    });
  });

  it('builds an array with the schema of its items', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          Tags:
            type: array
            items:
              type: string
          Orders:
            type: array
            items:
              $ref: '#/components/schemas/Tags'
    `);

    expect(model.schemas.map((named) => named.schema)).toEqual([
      { kind: 'array', items: { kind: 'scalar', scalar: 'string' } },
      { kind: 'array', items: { kind: 'ref', name: 'Tags' } },
    ]);
  });

  it('gives unknown items to an array that declares none, or a boolean', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          WithoutItems:
            type: array
          WithBooleanItems:
            type: array
            items: true
    `);

    expect(model.schemas.map((named) => named.schema)).toEqual([
      { kind: 'array', items: { kind: 'unknown' } },
      { kind: 'array', items: { kind: 'unknown' } },
    ]);
  });

  it('builds an object with its properties, and marks the required ones', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          Order:
            type: object
            required:
              - id
            properties:
              id:
                type: string
              status:
                $ref: '#/components/schemas/OrderStatus'
              notes: true
          OrderStatus:
            type: string
    `);

    expect(model.schemas[0].schema).toEqual({
      kind: 'object',
      properties: [
        { name: 'id', schema: { kind: 'scalar', scalar: 'string' }, required: true },
        { name: 'status', schema: { kind: 'ref', name: 'OrderStatus' }, required: false },
        { name: 'notes', schema: { kind: 'unknown' }, required: false },
      ],
    });
  });

  it('gives a property the description of its schema', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          Order:
            type: object
            properties:
              id:
                type: string
                description: The ID of the order.
    `);

    expect(model.schemas[0].schema).toEqual({
      kind: 'object',
      properties: [
        {
          name: 'id',
          description: 'The ID of the order.',
          schema: { kind: 'scalar', scalar: 'string', description: 'The ID of the order.' },
          required: false,
        },
      ],
    });
  });

  it('marks the readOnly and the writeOnly properties of an object', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          Order:
            type: object
            properties:
              id:
                type: string
                readOnly: true
              paymentToken:
                type: string
                writeOnly: true
    `);

    expect(model.schemas[0].schema).toEqual({
      kind: 'object',
      properties: [
        {
          name: 'id',
          schema: { kind: 'scalar', scalar: 'string' },
          required: false,
          readOnly: true,
        },
        {
          name: 'paymentToken',
          schema: { kind: 'scalar', scalar: 'string' },
          required: false,
          writeOnly: true,
        },
      ],
    });
  });

  it('builds an object for a schema with properties and no type', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          Order:
            properties:
              id:
                type: string
    `);

    expect(model.schemas[0].schema).toEqual({
      kind: 'object',
      properties: [{ name: 'id', schema: { kind: 'scalar', scalar: 'string' }, required: false }],
    });
  });

  it('builds an object without properties when additionalProperties is false', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          Empty:
            type: object
            additionalProperties: false
    `);

    expect(model.schemas[0].schema).toEqual({ kind: 'object', properties: [] });
  });

  it('builds a map of unknown values for an object without properties', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          FreeForm:
            type: object
          AnyValues:
            type: object
            additionalProperties: true
    `);

    expect(model.schemas.map((named) => named.schema)).toEqual([
      { kind: 'record', value: { kind: 'unknown' } },
      { kind: 'record', value: { kind: 'unknown' } },
    ]);
  });

  it('builds a map with the schema of additionalProperties', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          Prices:
            type: object
            additionalProperties:
              type: number
          PricesByMenu:
            additionalProperties:
              $ref: '#/components/schemas/Prices'
    `);

    expect(model.schemas.map((named) => named.schema)).toEqual([
      { kind: 'record', value: { kind: 'scalar', scalar: 'number' } },
      { kind: 'record', value: { kind: 'ref', name: 'Prices' } },
    ]);
  });
});

describe('buildApiModel: nullable schemas and lists of types', () => {
  it('builds a union with null for a type list that holds null', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          NullableName:
            type: [string, 'null']
    `);

    expect(model.schemas[0].schema).toEqual({
      kind: 'union',
      members: [{ kind: 'scalar', scalar: 'string' }, { kind: 'null' }],
    });
  });

  it('builds a union for a list of several types', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          StringOrInteger:
            type: [string, integer]
    `);

    expect(model.schemas[0].schema).toEqual({
      kind: 'union',
      members: [
        { kind: 'scalar', scalar: 'string' },
        { kind: 'scalar', scalar: 'integer' },
      ],
    });
  });

  it('builds that type for a list of one type', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          OnlyString:
            type: [string]
    `);

    expect(model.schemas[0].schema).toEqual({ kind: 'scalar', scalar: 'string' });
  });

  it('builds a union with null for nullable: true in OpenAPI 3.0', async () => {
    const { model } = await build(outdent`
      openapi: 3.0.4
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths: {}
      components:
        schemas:
          NullableName:
            type: string
            nullable: true
    `);

    expect(model.schemas[0].schema).toEqual({
      kind: 'union',
      members: [{ kind: 'scalar', scalar: 'string' }, { kind: 'null' }],
    });
  });
});

describe('buildApiModel: const and enum', () => {
  it('builds a literal for a const', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          ConstString:
            const: latte
          ConstNumber:
            const: 42
          ConstBoolean:
            const: false
    `);

    expect(model.schemas.map((named) => named.schema)).toEqual([
      { kind: 'literal', value: 'latte' },
      { kind: 'literal', value: 42 },
      { kind: 'literal', value: false },
    ]);
  });

  it('builds the null type for a const of null', async () => {
    const { model, findings } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          Nothing:
            const: null
    `);

    expect({ schema: model.schemas[0].schema, findings }).toEqual({
      schema: { kind: 'null' },
      findings: [],
    });
  });

  it('builds an enum with the type of its values', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          Sizes:
            enum: [small, large]
          Ratings:
            enum: [1, 2.5]
    `);

    expect(model.schemas.map((named) => named.schema)).toEqual([
      { kind: 'enum', scalar: 'string', values: ['small', 'large'] },
      { kind: 'enum', scalar: 'number', values: [1, 2.5] },
    ]);
  });

  it('builds an integer enum when the schema declares the integer type', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          Quantities:
            type: integer
            enum: [1, 2]
    `);

    expect(model.schemas[0].schema).toEqual({ kind: 'enum', scalar: 'integer', values: [1, 2] });
  });

  it('builds a string enum for values of several types', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          MixedValues:
            enum: [small, 2]
    `);

    expect(model.schemas[0].schema).toEqual({
      kind: 'enum',
      scalar: 'string',
      values: ['small', 2],
    });
  });

  it('builds a boolean for an enum of booleans, even of one value', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          BothValues:
            enum: [true, false]
          OneValue:
            enum: [true]
    `);

    expect(model.schemas.map((named) => named.schema)).toEqual([
      { kind: 'scalar', scalar: 'boolean' },
      { kind: 'scalar', scalar: 'boolean' },
    ]);
  });

  it('builds a union with null for an enum that holds null', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          Size:
            enum: [small, large, null]
          InStock:
            enum: [true, false, null]
    `);

    expect(model.schemas.map((named) => named.schema)).toEqual([
      {
        kind: 'union',
        members: [{ kind: 'enum', scalar: 'string', values: ['small', 'large'] }, { kind: 'null' }],
      },
      { kind: 'union', members: [{ kind: 'scalar', scalar: 'boolean' }, { kind: 'null' }] },
    ]);
  });

  it('builds the null type for an enum that holds only null', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          OnlyNull:
            enum: [null]
    `);

    expect(model.schemas[0].schema).toEqual({ kind: 'null' });
  });

  it('adds null once when both the type list and the enum hold it', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          Size:
            type: [string, 'null']
            enum: [small, null]
    `);

    expect(model.schemas[0].schema).toEqual({
      kind: 'union',
      members: [{ kind: 'enum', scalar: 'string', values: ['small'] }, { kind: 'null' }],
    });
  });

  it('builds the nullable type when the enum of a nullable type holds only null', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          Size:
            type: [string, 'null']
            enum: [null]
    `);

    expect(model.schemas[0].schema).toEqual({
      kind: 'union',
      members: [{ kind: 'scalar', scalar: 'string' }, { kind: 'null' }],
    });
  });

  it('gives the unknown type to a const that holds an object, and reports it', async () => {
    const { model, findings } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          DefaultOrder:
            const:
              size: small
    `);

    expect({ schema: model.schemas[0].schema, findings }).toMatchInlineSnapshot(`
      {
        "findings": [
          {
            "kind": "description-ignored",
            "message": "the const at #/components/schemas/DefaultOrder holds a value that is not a string, a number, or a boolean, so the generated type is unknown.",
            "operations": [],
          },
        ],
        "schema": {
          "description": undefined,
          "kind": "unknown",
        },
      }
    `);
  });

  it('gives the unknown type to an enum that holds an object, and reports it', async () => {
    const { model, findings } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          OrderPresets:
            enum:
              - size: small
              - size: large
    `);

    expect({ schema: model.schemas[0].schema, findings }).toMatchInlineSnapshot(`
      {
        "findings": [
          {
            "kind": "description-ignored",
            "message": "the enum at #/components/schemas/OrderPresets holds a value that is not a string, a number, or a boolean, so the generated type is unknown.",
            "operations": [],
          },
        ],
        "schema": {
          "description": undefined,
          "kind": "unknown",
        },
      }
    `);
  });
});

describe('buildApiModel: oneOf and anyOf', () => {
  it('builds a union for oneOf', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          MenuItem:
            oneOf:
              - $ref: '#/components/schemas/Beverage'
              - $ref: '#/components/schemas/Dessert'
          Beverage:
            type: object
          Dessert:
            type: object
    `);

    expect(model.schemas[0].schema).toEqual({
      kind: 'union',
      members: [
        { kind: 'ref', name: 'Beverage' },
        { kind: 'ref', name: 'Dessert' },
      ],
    });
  });

  it('builds a union for anyOf', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          Price:
            anyOf:
              - type: number
              - type: string
    `);

    expect(model.schemas[0].schema).toEqual({
      kind: 'union',
      members: [
        { kind: 'scalar', scalar: 'number' },
        { kind: 'scalar', scalar: 'string' },
      ],
    });
  });

  it('leaves a member without a type out of a union', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          Price:
            oneOf:
              - type: number
              - {}
              - type: string
    `);

    expect(model.schemas[0].schema).toEqual({
      kind: 'union',
      members: [
        { kind: 'scalar', scalar: 'number' },
        { kind: 'scalar', scalar: 'string' },
      ],
    });
  });

  it('builds the only member that has a type instead of a union', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          Price:
            oneOf:
              - type: number
              - {}
    `);

    expect(model.schemas[0].schema).toEqual({ kind: 'scalar', scalar: 'number' });
  });

  it('gives the unknown type to a union whose members have no type', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          Anything:
            oneOf:
              - {}
              - {}
    `);

    expect(model.schemas[0].schema).toEqual({ kind: 'unknown' });
  });

  it('reads the discriminator mapping, with a schema name or a $ref as a value', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          MenuItem:
            oneOf:
              - $ref: '#/components/schemas/Beverage'
              - $ref: '#/components/schemas/Dessert'
            discriminator:
              propertyName: category
              mapping:
                drink: '#/components/schemas/Beverage'
                cake: Dessert
          Beverage:
            type: object
          Dessert:
            type: object
    `);

    expect(model.schemas[0].schema).toMatchObject({
      discriminator: {
        propertyName: 'category',
        mapping: [
          { value: 'drink', schemaName: 'Beverage' },
          { value: 'cake', schemaName: 'Dessert' },
        ],
      },
    });
  });

  it('maps each $ref member by its schema name when the discriminator has no mapping', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          MenuItem:
            oneOf:
              - $ref: '#/components/schemas/Beverage'
              - $ref: '#/components/schemas/Dessert'
            discriminator:
              propertyName: category
          Beverage:
            type: object
          Dessert:
            type: object
    `);

    expect(model.schemas[0].schema).toMatchObject({
      discriminator: {
        propertyName: 'category',
        mapping: [
          { value: 'Beverage', schemaName: 'Beverage' },
          { value: 'Dessert', schemaName: 'Dessert' },
        ],
      },
    });
  });

  it('keeps a mapping to schemas that are not direct members of the union', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          MenuItem:
            oneOf:
              - $ref: '#/components/schemas/Food'
              - $ref: '#/components/schemas/Merchandise'
            discriminator:
              propertyName: category
              mapping:
                drink: '#/components/schemas/Beverage'
                cake: '#/components/schemas/Dessert'
                mug: '#/components/schemas/Merchandise'
          Food:
            oneOf:
              - $ref: '#/components/schemas/Beverage'
              - $ref: '#/components/schemas/Dessert'
          Beverage:
            type: object
          Dessert:
            type: object
          Merchandise:
            type: object
    `);

    expect(model.schemas[0].schema).toMatchObject({
      discriminator: {
        mapping: [
          { value: 'drink', schemaName: 'Beverage' },
          { value: 'cake', schemaName: 'Dessert' },
          { value: 'mug', schemaName: 'Merchandise' },
        ],
      },
    });
  });

  it('leaves a $ref member with keywords beside it out of the discriminator mapping', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          MenuItem:
            oneOf:
              - $ref: '#/components/schemas/Beverage'
                properties:
                  volume:
                    type: number
              - $ref: '#/components/schemas/Dessert'
            discriminator:
              propertyName: category
          Beverage:
            type: object
          Dessert:
            type: object
    `);

    expect(model.schemas[0].schema).toMatchObject({
      discriminator: { mapping: [{ value: 'Dessert', schemaName: 'Dessert' }] },
    });
  });

  it('builds no discriminator when no member is a named schema', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          MenuItem:
            oneOf:
              - type: object
              - type: string
            discriminator:
              propertyName: category
    `);

    expect(model.schemas[0].schema).toEqual({
      kind: 'union',
      members: [
        { kind: 'record', value: { kind: 'unknown' } },
        { kind: 'scalar', scalar: 'string' },
      ],
    });
  });
});

describe('buildApiModel: allOf', () => {
  it('builds an intersection for allOf', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          Beverage:
            allOf:
              - $ref: '#/components/schemas/MenuBaseItem'
              - $ref: '#/components/schemas/Priced'
          MenuBaseItem:
            type: object
          Priced:
            type: object
    `);

    expect(model.schemas[0].schema).toEqual({
      kind: 'intersection',
      members: [
        { kind: 'ref', name: 'MenuBaseItem' },
        { kind: 'ref', name: 'Priced' },
      ],
    });
  });

  it('adds the properties beside allOf as one more member', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          Beverage:
            allOf:
              - $ref: '#/components/schemas/MenuBaseItem'
            required:
              - volume
            properties:
              volume:
                type: number
          MenuBaseItem:
            type: object
    `);

    expect(model.schemas[0].schema).toEqual({
      kind: 'intersection',
      members: [
        {
          kind: 'object',
          properties: [
            { name: 'volume', schema: { kind: 'scalar', scalar: 'number' }, required: true },
          ],
        },
        { kind: 'ref', name: 'MenuBaseItem' },
      ],
    });
  });

  it('builds the member instead of an intersection for an allOf with one member', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          Beverage:
            description: A drink on the menu.
            allOf:
              - $ref: '#/components/schemas/MenuBaseItem'
          MenuBaseItem:
            type: object
    `);

    expect(model.schemas[0].schema).toEqual({
      kind: 'ref',
      name: 'MenuBaseItem',
      description: 'A drink on the menu.',
    });
  });

  it('keeps the description of the only member before the description of its allOf', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          Name:
            description: The name of a menu item.
            allOf:
              - type: string
                description: A name.
    `);

    expect(model.schemas[0].schema).toEqual({
      kind: 'scalar',
      scalar: 'string',
      description: 'A name.',
    });
  });

  it('merges the validation keywords of an allOf with those of its only member, which win', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          Name:
            deprecated: true
            minLength: 3
            allOf:
              - type: string
                minLength: 1
                maxLength: 10
    `);

    expect(model.schemas[0].schema).toEqual({
      kind: 'scalar',
      scalar: 'string',
      metadata: { deprecated: true, minLength: 1, maxLength: 10 },
    });
  });

  it('gives the unknown type to a boolean member', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          Name:
            allOf:
              - true
              - type: string
    `);

    expect(model.schemas[0].schema).toEqual({
      kind: 'intersection',
      members: [{ kind: 'unknown' }, { kind: 'scalar', scalar: 'string' }],
    });
  });
});

describe('buildApiModel: validation keywords', () => {
  it('keeps the bounds of a number', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          Price:
            type: number
            minimum: 0
            maximum: 100
            multipleOf: 0.5
          Discount:
            type: number
            exclusiveMinimum: 0
            exclusiveMaximum: 1
    `);

    expect(model.schemas.map((named) => named.schema.metadata)).toEqual([
      { minimum: 0, maximum: 100, multipleOf: 0.5 },
      { exclusiveMinimum: 0, exclusiveMaximum: 1 },
    ]);
  });

  it('reads a boolean exclusiveMinimum and exclusiveMaximum of OpenAPI 3.0', async () => {
    const { model } = await build(outdent`
      openapi: 3.0.4
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths: {}
      components:
        schemas:
          Discount:
            type: number
            minimum: 0
            exclusiveMinimum: true
            maximum: 1
            exclusiveMaximum: true
          Price:
            type: number
            minimum: 0
            exclusiveMinimum: false
            maximum: 100
            exclusiveMaximum: false
    `);

    expect(model.schemas.map((named) => named.schema.metadata)).toEqual([
      { exclusiveMinimum: 0, exclusiveMaximum: 1 },
      { minimum: 0, maximum: 100 },
    ]);
  });

  it('keeps the length, the pattern, and the format of a string', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          Name:
            type: string
            minLength: 1
            maxLength: 50
            pattern: ^[A-Z]
            format: hostname
    `);

    expect(model.schemas[0].schema.metadata).toEqual({
      minLength: 1,
      maxLength: 50,
      pattern: '^[A-Z]',
      format: 'hostname',
    });
  });

  it('keeps the size and the uniqueness of an array', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          Tags:
            type: array
            minItems: 1
            maxItems: 5
            uniqueItems: true
    `);

    expect(model.schemas[0].schema.metadata).toEqual({
      minItems: 1,
      maxItems: 5,
      uniqueItems: true,
    });
  });

  it('keeps deprecated', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          Name:
            type: string
            deprecated: true
    `);

    expect(model.schemas[0].schema.metadata).toEqual({ deprecated: true });
  });

  it('keeps the default and the example', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          Price:
            type: number
            default: 5
            example: 4.5
    `);

    expect(model.schemas[0].schema.metadata).toEqual({ default: 5, example: 4.5 });
  });

  it('takes the first of examples as the example', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          Price:
            type: number
            examples: [4.5, 6]
    `);

    expect(model.schemas[0].schema.metadata).toEqual({ example: 4.5 });
  });

  it('has no metadata for a schema without such keywords, or with false ones', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          Name:
            type: string
          Tags:
            type: array
            deprecated: false
            uniqueItems: false
    `);

    expect(model.schemas.map((named) => named.schema.metadata)).toEqual([undefined, undefined]);
  });
});

describe('buildApiModel: references', () => {
  it('copies the target of a named schema that only points at another one', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          OrderAlias:
            $ref: '#/components/schemas/Order'
          Order:
            type: string
            description: An order.
            maxLength: 10
    `);

    expect(model.schemas[0]).toEqual({
      name: 'OrderAlias',
      description: 'An order.',
      schema: {
        kind: 'scalar',
        scalar: 'string',
        description: 'An order.',
        metadata: { maxLength: 10 },
      },
    });
  });

  it('copies the last target of a chain of such named schemas', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          AliasOfAlias:
            $ref: '#/components/schemas/OrderAlias'
          OrderAlias:
            $ref: '#/components/schemas/Order'
          Order:
            type: string
    `);

    expect(model.schemas[0].schema).toEqual({ kind: 'scalar', scalar: 'string' });
  });

  it('gives such a copy the description and the validation keywords beside its $ref', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          DescribedOrder:
            $ref: '#/components/schemas/Order'
            description: The order of a customer.
            deprecated: true
          Order:
            type: string
            description: An order.
            maxLength: 10
    `);

    expect(model.schemas[0]).toEqual({
      name: 'DescribedOrder',
      description: 'The order of a customer.',
      schema: {
        kind: 'scalar',
        scalar: 'string',
        description: 'The order of a customer.',
        metadata: { maxLength: 10, deprecated: true },
      },
    });
  });

  it('applies the properties beside a $ref together with its target', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          OrderCreate:
            $ref: '#/components/schemas/Order'
            required:
              - paymentMethod
            properties:
              paymentMethod:
                type: string
          Order:
            type: object
    `);

    expect(model.schemas[0].schema).toEqual({
      kind: 'intersection',
      members: [
        {
          kind: 'object',
          properties: [
            { name: 'paymentMethod', schema: { kind: 'scalar', scalar: 'string' }, required: true },
          ],
        },
        { kind: 'ref', name: 'Order' },
      ],
    });
  });

  it('applies a oneOf and an allOf beside a $ref together with its target', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          OrderedItem:
            $ref: '#/components/schemas/Order'
            oneOf:
              - $ref: '#/components/schemas/Beverage'
              - $ref: '#/components/schemas/Dessert'
            allOf:
              - $ref: '#/components/schemas/Priced'
          Order:
            type: object
          Beverage:
            type: object
          Dessert:
            type: object
          Priced:
            type: object
    `);

    expect(model.schemas[0].schema).toEqual({
      kind: 'intersection',
      members: [
        { kind: 'ref', name: 'Order' },
        {
          kind: 'union',
          members: [
            { kind: 'ref', name: 'Beverage' },
            { kind: 'ref', name: 'Dessert' },
          ],
        },
        { kind: 'ref', name: 'Priced' },
      ],
    });
  });

  it('keeps a $ref with only a description beside it as a reference', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          Receipt:
            type: object
            properties:
              order:
                $ref: '#/components/schemas/Order'
                description: The order of the receipt.
          Order:
            type: object
    `);

    expect(model.schemas[0].schema).toEqual({
      kind: 'object',
      properties: [
        {
          name: 'order',
          description: 'The order of the receipt.',
          schema: { kind: 'ref', name: 'Order' },
          required: false,
        },
      ],
    });
  });

  it('ignores the keywords beside a $ref in OpenAPI 3.0', async () => {
    const { model } = await build(outdent`
      openapi: 3.0.4
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths: {}
      components:
        schemas:
          Receipt:
            type: object
            properties:
              order:
                $ref: '#/components/schemas/Order'
                required:
                  - paymentMethod
                properties:
                  paymentMethod:
                    type: string
          Order:
            type: object
    `);

    expect(model.schemas[0].schema).toEqual({
      kind: 'object',
      properties: [{ name: 'order', schema: { kind: 'ref', name: 'Order' }, required: false }],
    });
  });

  it('reads the schema name from a $ref with JSON pointer escapes', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          Sizes:
            type: array
            items:
              $ref: '#/components/schemas/Menu~1Item~0Size'
          Menu/Item~Size:
            type: string
    `);

    expect(model.schemas).toEqual([
      { name: 'Sizes', schema: { kind: 'array', items: { kind: 'ref', name: 'Menu_Item_Size' } } },
      { name: 'Menu_Item_Size', schema: { kind: 'scalar', scalar: 'string' } },
    ]);
  });

  it('reads the schema name from a percent-encoded $ref', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          Items:
            type: array
            items:
              $ref: '#/components/schemas/Order%20Item'
          Order Item:
            type: string
    `);

    expect(model.schemas).toEqual([
      { name: 'Items', schema: { kind: 'array', items: { kind: 'ref', name: 'Order_Item' } } },
      { name: 'Order_Item', schema: { kind: 'scalar', scalar: 'string' } },
    ]);
  });

  it('builds a $ref to a schema outside components.schemas in place', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          OrderFilter:
            type: object
            properties:
              status:
                $ref: '#/components/schemas/Order/properties/status'
          Order:
            type: object
            properties:
              status:
                type: string
                maxLength: 10
    `);

    expect(model.schemas[0].schema).toEqual({
      kind: 'object',
      properties: [
        {
          name: 'status',
          schema: { kind: 'scalar', scalar: 'string', metadata: { maxLength: 10 } },
          required: false,
        },
      ],
    });
  });

  it('builds a reference for a $ref that leads to a named schema through another $ref', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          OrderFilter:
            type: object
            properties:
              customer:
                $ref: '#/components/schemas/Order/properties/customer'
          Order:
            type: object
            properties:
              customer:
                $ref: '#/components/schemas/Customer'
          Customer:
            type: object
    `);

    expect(model.schemas[0].schema).toEqual({
      kind: 'object',
      properties: [
        { name: 'customer', schema: { kind: 'ref', name: 'Customer' }, required: false },
      ],
    });
  });

  it('lets a named schema contain itself', async () => {
    const { model, findings } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          MenuItem:
            type: object
            properties:
              related:
                $ref: '#/components/schemas/MenuItem'
    `);

    expect({ schema: model.schemas[0].schema, findings }).toEqual({
      schema: {
        kind: 'object',
        properties: [
          { name: 'related', schema: { kind: 'ref', name: 'MenuItem' }, required: false },
        ],
      },
      findings: [],
    });
  });

  it('gives the unknown type to a schema outside components.schemas that contains itself, and reports it', async () => {
    const { model, findings } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          MenuItem:
            type: object
            properties:
              options:
                type: array
                items:
                  $ref: '#/components/schemas/MenuItem/properties/options'
    `);

    expect({ schema: model.schemas[0].schema, findings }).toMatchInlineSnapshot(`
      {
        "findings": [
          {
            "kind": "description-ignored",
            "message": "the schema at #/components/schemas/MenuItem/properties/options contains itself, which only a schema in components.schemas can do, so the generated type is unknown there. Move the schema to components.schemas.",
            "operations": [],
          },
        ],
        "schema": {
          "description": undefined,
          "kind": "object",
          "properties": [
            {
              "description": undefined,
              "name": "options",
              "required": false,
              "schema": {
                "description": undefined,
                "items": {
                  "kind": "unknown",
                },
                "kind": "array",
              },
            },
          ],
        },
      }
    `);
  });

  it('exports only the schemas of components.schemas', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        parameters:
          Limit:
            name: limit
            in: query
            schema:
              type: integer
              $defs:
                PageSize:
                  type: integer
        schemas:
          Order:
            type: string
            $defs:
              OrderId:
                type: string
    `);

    expect(model.schemas.map((schema) => schema.name)).toEqual(['Order']);
  });
});

describe('buildApiModel: readOnly and writeOnly properties', () => {
  it('leaves the readOnly properties out of a request body', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /orders:
          post:
            requestBody:
              content:
                application/json:
                  schema:
                    $ref: '#/components/schemas/Order'
            responses:
              '204':
                description: No content.
      components:
        schemas:
          Order:
            type: object
            properties:
              id:
                type: string
                readOnly: true
              customerName:
                type: string
              paymentToken:
                type: string
                writeOnly: true
              createdAt:
                type: string
                readOnly: true
    `);

    expect(model.services[0].operations[0].requestBody?.schema).toEqual({
      kind: 'omit',
      base: 'Order',
      keys: ['id', 'createdAt'],
    });
  });

  it('leaves the writeOnly properties out of a success response', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /orders:
          get:
            responses:
              '200':
                description: The order.
                content:
                  application/json:
                    schema:
                      $ref: '#/components/schemas/Order'
      components:
        schemas:
          Order:
            type: object
            properties:
              id:
                type: string
                readOnly: true
              paymentToken:
                type: string
                writeOnly: true
    `);

    expect(model.services[0].operations[0].successResponses[0].schema).toEqual({
      kind: 'omit',
      base: 'Order',
      keys: ['paymentToken'],
    });
  });

  it('keeps the writeOnly properties in an error response', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /orders:
          get:
            responses:
              '400':
                description: The order is not valid.
                content:
                  application/json:
                    schema:
                      $ref: '#/components/schemas/Order'
      components:
        schemas:
          Order:
            type: object
            properties:
              paymentToken:
                type: string
                writeOnly: true
    `);

    expect(model.services[0].operations[0].errorResponses[0].schema).toEqual({
      kind: 'ref',
      name: 'Order',
    });
  });

  it('keeps a body whose schema has no such property as a reference', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /orders:
          post:
            requestBody:
              content:
                application/json:
                  schema:
                    $ref: '#/components/schemas/Order'
            responses:
              '204':
                description: No content.
      components:
        schemas:
          Order:
            type: object
            properties:
              customerName:
                type: string
    `);

    expect(model.services[0].operations[0].requestBody?.schema).toEqual({
      kind: 'ref',
      name: 'Order',
    });
  });

  it('leaves them out of the items of a list', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /orders:
          post:
            requestBody:
              content:
                application/json:
                  schema:
                    type: array
                    items:
                      $ref: '#/components/schemas/Order'
            responses:
              '204':
                description: No content.
      components:
        schemas:
          Order:
            type: object
            properties:
              id:
                type: string
                readOnly: true
    `);

    expect(model.services[0].operations[0].requestBody?.schema).toEqual({
      kind: 'array',
      items: { kind: 'omit', base: 'Order', keys: ['id'] },
    });
  });

  it('leaves them out of the values of a map', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /orders:
          post:
            requestBody:
              content:
                application/json:
                  schema:
                    type: object
                    additionalProperties:
                      $ref: '#/components/schemas/Order'
            responses:
              '204':
                description: No content.
      components:
        schemas:
          Order:
            type: object
            properties:
              id:
                type: string
                readOnly: true
    `);

    expect(model.services[0].operations[0].requestBody?.schema).toEqual({
      kind: 'record',
      value: { kind: 'omit', base: 'Order', keys: ['id'] },
    });
  });

  it('leaves them out of an inline object and of its properties', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /tables:
          post:
            requestBody:
              content:
                application/json:
                  schema:
                    type: object
                    properties:
                      id:
                        type: string
                        readOnly: true
                      order:
                        $ref: '#/components/schemas/Order'
            responses:
              '204':
                description: No content.
      components:
        schemas:
          Order:
            type: object
            properties:
              id:
                type: string
                readOnly: true
    `);

    expect(model.services[0].operations[0].requestBody?.schema).toEqual({
      kind: 'object',
      properties: [
        { name: 'order', schema: { kind: 'omit', base: 'Order', keys: ['id'] }, required: false },
      ],
    });
  });

  it('finds them in the members of an allOf, each once', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /menu:
          post:
            requestBody:
              content:
                application/json:
                  schema:
                    $ref: '#/components/schemas/Beverage'
            responses:
              '204':
                description: No content.
      components:
        schemas:
          Beverage:
            allOf:
              - $ref: '#/components/schemas/MenuBaseItem'
              - type: object
                properties:
                  id:
                    type: string
                    readOnly: true
                  rating:
                    type: number
                    readOnly: true
          MenuBaseItem:
            type: object
            properties:
              id:
                type: string
                readOnly: true
    `);

    expect(model.services[0].operations[0].requestBody?.schema).toEqual({
      kind: 'omit',
      base: 'Beverage',
      keys: ['id', 'rating'],
    });
  });

  it('finds them in an allOf that refers to its own schema', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /menu:
          post:
            requestBody:
              content:
                application/json:
                  schema:
                    $ref: '#/components/schemas/MenuNode'
            responses:
              '204':
                description: No content.
      components:
        schemas:
          MenuNode:
            allOf:
              - $ref: '#/components/schemas/MenuNode'
              - type: object
                properties:
                  id:
                    type: string
                    readOnly: true
    `);

    expect(model.services[0].operations[0].requestBody?.schema).toEqual({
      kind: 'omit',
      base: 'MenuNode',
      keys: ['id'],
    });
  });

  it('applies a readOnly beside the $ref of a property from OpenAPI 3.1 on', async () => {
    const { model, findings } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /orders:
          post:
            requestBody:
              content:
                application/json:
                  schema:
                    $ref: '#/components/schemas/Order'
            responses:
              '204':
                description: No content.
      components:
        schemas:
          Order:
            type: object
            properties:
              receipt:
                $ref: '#/components/schemas/Receipt'
                readOnly: true
          Receipt:
            type: object
    `);

    expect({ body: model.services[0].operations[0].requestBody?.schema, findings }).toEqual({
      body: { kind: 'omit', base: 'Order', keys: ['receipt'] },
      findings: [],
    });
  });

  it('ignores a readOnly beside the $ref of a property in OpenAPI 3.0, and reports it', async () => {
    const { model, findings } = await build(outdent`
      openapi: 3.0.4
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /orders:
          post:
            requestBody:
              content:
                application/json:
                  schema:
                    $ref: '#/components/schemas/Order'
            responses:
              '204':
                description: No content.
      components:
        schemas:
          Order:
            type: object
            properties:
              receipt:
                $ref: '#/components/schemas/Receipt'
                readOnly: true
          Receipt:
            type: object
    `);

    expect({
      body: model.services[0].operations[0].requestBody?.schema,
      findings,
    }).toMatchInlineSnapshot(`
      {
        "body": {
          "kind": "ref",
          "name": "Order",
        },
        "findings": [
          {
            "kind": "description-ignored",
            "message": ""receipt" declares readOnly beside a $ref, which OpenAPI 3.0 ignores — the property stays in request bodies. Inline the schema, wrap the $ref in allOf, or move the description to OpenAPI 3.1.",
            "operations": [],
          },
        ],
      }
    `);
  });
});

describe('buildApiModel: security schemes', () => {
  it('builds a bearer scheme for oauth2, openIdConnect, and HTTP bearer', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        securitySchemes:
          OAuth2:
            type: oauth2
            flows: {}
          OpenId:
            type: openIdConnect
            openIdConnectUrl: https://cafe.redocly.com/.well-known/openid-configuration
          Bearer:
            type: http
            scheme: Bearer
    `);

    expect(model.securitySchemes).toEqual([
      { kind: 'bearer', key: 'OAuth2' },
      { kind: 'bearer', key: 'OpenId' },
      { kind: 'bearer', key: 'Bearer' },
    ]);
  });

  it('builds a basic scheme for HTTP basic, whatever the case of the scheme name', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        securitySchemes:
          Basic:
            type: http
            scheme: basic
          BasicInCapitals:
            type: http
            scheme: BASIC
    `);

    expect(model.securitySchemes).toEqual([
      { kind: 'basic', key: 'Basic' },
      { kind: 'basic', key: 'BasicInCapitals' },
    ]);
  });

  it('builds an API key scheme with the name of its header or of its query parameter', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        securitySchemes:
          HeaderKey:
            type: apiKey
            in: header
            name: X-API-Key
          QueryKey:
            type: apiKey
            in: query
            name: api_key
    `);

    expect(model.securitySchemes).toEqual([
      { kind: 'apiKeyHeader', key: 'HeaderKey', headerName: 'X-API-Key' },
      { kind: 'apiKeyQuery', key: 'QueryKey', paramName: 'api_key' },
    ]);
  });

  it('builds an API key scheme in a cookie, and reports that browsers ignore it', async () => {
    const { model, findings } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        securitySchemes:
          CookieKey:
            type: apiKey
            in: cookie
            name: session
    `);

    expect({ securitySchemes: model.securitySchemes, findings }).toMatchInlineSnapshot(`
      {
        "findings": [
          {
            "kind": "browser-unsupported",
            "message": "security scheme "CookieKey" sends its credential in the Cookie header, which browsers ignore — cookie auth works only in server-side clients.",
            "operations": [],
          },
        ],
        "securitySchemes": [
          {
            "cookieName": "session",
            "key": "CookieKey",
            "kind": "apiKeyCookie",
          },
        ],
      }
    `);
  });

  it('resolves a $ref to a security scheme, and keeps the key of the $ref', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        securitySchemes:
          StaffKey:
            $ref: '#/components/securitySchemes/ApiKey'
          ApiKey:
            type: apiKey
            in: header
            name: X-API-Key
    `);

    expect(model.securitySchemes[0]).toEqual({
      kind: 'apiKeyHeader',
      key: 'StaffKey',
      headerName: 'X-API-Key',
    });
  });

  it('leaves out a scheme whose credential the client cannot send', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        securitySchemes:
          Digest:
            type: http
            scheme: digest
          MutualTls:
            type: mutualTLS
    `);

    expect(model.securitySchemes).toEqual([]);
  });
});

describe('buildApiModel: security of an operation', () => {
  it('takes the security of the operation', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /orders:
          get:
            security:
              - OAuth2:
                  - orders:read
            responses:
              '204':
                description: No content.
      components:
        securitySchemes:
          OAuth2:
            type: oauth2
            flows: {}
    `);

    expect(model.services[0].operations[0].security).toEqual([['OAuth2']]);
  });

  it('takes the security of the description when the operation declares none', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      security:
        - OAuth2: []
      paths:
        /orders:
          get:
            responses:
              '204':
                description: No content.
      components:
        securitySchemes:
          OAuth2:
            type: oauth2
            flows: {}
    `);

    expect(model.services[0].operations[0].security).toEqual([['OAuth2']]);
  });

  it('lets an operation turn the security of the description off', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      security:
        - OAuth2: []
      paths:
        /orders:
          get:
            security: []
            responses:
              '204':
                description: No content.
      components:
        securitySchemes:
          OAuth2:
            type: oauth2
            flows: {}
    `);

    expect(model.services[0].operations[0].security).toEqual([]);
  });

  it('keeps each alternative apart', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /orders:
          get:
            security:
              - OAuth2: []
              - ApiKey: []
            responses:
              '204':
                description: No content.
      components:
        securitySchemes:
          OAuth2:
            type: oauth2
            flows: {}
          ApiKey:
            type: apiKey
            in: header
            name: X-API-Key
    `);

    expect(model.services[0].operations[0].security).toEqual([['OAuth2'], ['ApiKey']]);
  });

  it('keeps the schemes of one alternative together', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /orders:
          get:
            security:
              - OAuth2: []
                ApiKey: []
            responses:
              '204':
                description: No content.
      components:
        securitySchemes:
          OAuth2:
            type: oauth2
            flows: {}
          ApiKey:
            type: apiKey
            in: header
            name: X-API-Key
    `);

    expect(model.services[0].operations[0].security).toEqual([['OAuth2', 'ApiKey']]);
  });

  it('leaves out the empty alternative, which makes the security optional', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /menu:
          get:
            security:
              - {}
              - OAuth2: []
            responses:
              '204':
                description: No content.
      components:
        securitySchemes:
          OAuth2:
            type: oauth2
            flows: {}
    `);

    expect(model.services[0].operations[0].security).toEqual([['OAuth2']]);
  });

  it('leaves out an alternative with a scheme whose credential the client cannot send', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /orders:
          get:
            security:
              - MutualTls: []
              - MutualTls: []
                OAuth2: []
              - OAuth2: []
            responses:
              '204':
                description: No content.
      components:
        securitySchemes:
          OAuth2:
            type: oauth2
            flows: {}
          MutualTls:
            type: mutualTLS
    `);

    expect(model.services[0].operations[0].security).toEqual([['OAuth2']]);
  });
});

describe('buildApiModel: names the generated code cannot use', () => {
  it('renames a schema once when two operations share the response that refers to it', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /menu:
          get:
            responses:
              '200':
                $ref: '#/components/responses/MenuItems'
        /menu/featured:
          get:
            responses:
              '200':
                $ref: '#/components/responses/MenuItems'
      components:
        responses:
          MenuItems:
            description: A list of menu items.
            content:
              application/json:
                schema:
                  type: array
                  items:
                    $ref: '#/components/schemas/menu-item'
        schemas:
          menu-item:
            type: object
          menu_item:
            type: object
    `);

    const schemas = model.services[0].operations.map(
      (operation) => operation.successResponses[0].schema
    );
    expect(schemas).toEqual([
      { kind: 'array', items: { kind: 'ref', name: 'menu_item' } },
      { kind: 'array', items: { kind: 'ref', name: 'menu_item' } },
    ]);
  });

  it('renames a discriminator target once when a named schema is a copy of the union', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      components:
        schemas:
          MenuEntry:
            $ref: '#/components/schemas/MenuChoice'
          MenuChoice:
            oneOf:
              - $ref: '#/components/schemas/menu-item'
              - $ref: '#/components/schemas/menu_item'
            discriminator:
              propertyName: kind
              mapping:
                dish: '#/components/schemas/menu-item'
                drink: '#/components/schemas/menu_item'
          menu-item:
            type: object
          menu_item:
            type: object
    `);

    const mapping = [
      { value: 'dish', schemaName: 'menu_item' },
      { value: 'drink', schemaName: 'menu_item_2' },
    ];
    expect(model.schemas.slice(0, 2).map((named) => named.schema)).toMatchObject([
      { discriminator: { mapping } },
      { discriminator: { mapping } },
    ]);
  });

  it('renames the schema of the events of a stream', async () => {
    const { model } = await build(outdent`
      openapi: 3.1.0
      info:
        title: Redocly Cafe
        version: 1.0.0
      paths:
        /menu/events:
          get:
            responses:
              '200':
                description: The menu items, as they change.
                content:
                  text/event-stream:
                    schema:
                      $ref: '#/components/schemas/menu-event'
      components:
        schemas:
          menu-event:
            type: object
            properties:
              internalNote:
                type: string
                writeOnly: true
    `);

    expect(model.services[0].operations[0].sse).toEqual({
      eventSchema: { kind: 'ref', name: 'menu_event' },
      dataKind: 'json',
    });
  });
});

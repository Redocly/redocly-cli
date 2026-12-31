import { AbortFlowError, createConfig, logger } from '@redocly/openapi-core';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import { type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { outdent } from 'outdent';

import type { CommandArgs } from '../../../wrapper.js';
import { getOperationArgs, handleRequest, type RequestArgv } from '../index.js';

describe('request', () => {
  let folder: string;
  let api: string;
  let server: Server;
  let received: Pick<IncomingMessage, 'method' | 'url' | 'headers'>[];
  let stdout: string;
  let stderr: string;

  beforeEach(async () => {
    received = [];
    stdout = '';
    stderr = '';
    vi.spyOn(logger, 'output').mockImplementation((text) => {
      stdout += text;
      return true;
    });
    vi.spyOn(logger, 'info').mockImplementation((text) => {
      stderr += text;
      return true;
    });

    server = createServer(({ method, url, headers }, response) => {
      received.push({ method, url, headers });
      const isFound = url !== '/orders/missing';
      response.writeHead(isFound ? 200 : 404, { 'content-type': 'application/json' });
      response.end(JSON.stringify(isFound ? { items: [] } : { title: 'Order not found' }));
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

    folder = mkdtempSync(join(tmpdir(), 'redocly-request-'));
    api = join(folder, 'cafe.yaml');
    writeFileSync(
      api,
      outdent`
        openapi: 3.1.0
        info:
          title: Redocly Cafe
          version: 1.0.0
        servers:
          - url: http://127.0.0.1:${(server.address() as AddressInfo).port}
        security:
          - OAuth2: []
        paths:
          /orders:
            get:
              operationId: listOrders
              summary: List all orders
              parameters:
                - name: X-Tenant
                  in: header
                  required: true
                  schema:
                    type: string
                - name: limit
                  in: query
                  schema:
                    type: integer
              responses:
                '200':
                  description: Orders.
                  content:
                    application/json:
                      schema:
                        $ref: '#/components/schemas/OrderList'
            post:
              operationId: createOrder
              summary: Create an order
              requestBody:
                required: true
                content:
                  application/json:
                    schema:
                      $ref: '#/components/schemas/Order'
              responses:
                '201':
                  description: Created.
          /orders/{orderId}:
            get:
              operationId: getOrderById
              summary: Get an order
              parameters:
                - name: orderId
                  in: path
                  required: true
                  schema:
                    type: string
              responses:
                '200':
                  description: Order.
                  content:
                    application/json:
                      schema:
                        $ref: '#/components/schemas/Order'
        components:
          securitySchemes:
            OAuth2:
              type: http
              scheme: bearer
          schemas:
            Order:
              type: object
              properties:
                customerName:
                  type: string
            OrderList:
              type: object
              properties:
                items:
                  type: array
                  items:
                    type: object
      `
    );
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    rmSync(folder, { recursive: true });
    await new Promise((resolve) => server.close(resolve));
  });

  async function request(...rawArgs: string[]) {
    const headerIndex = rawArgs.indexOf('-H');
    const header = headerIndex === -1 ? undefined : [rawArgs[headerIndex + 1]];
    await handleRequest({
      argv: { api, header, operationArgs: getOperationArgs(['request', api, ...rawArgs], api) },
      config: await createConfig({}),
      version: 'test',
    } as CommandArgs<RequestArgv>);
  }

  it('sends query and header parameters with the headers of the user', async () => {
    await request(
      'listOrders',
      '-H',
      'Authorization: Bearer secret-token',
      '--limit',
      '1',
      '--x-tenant',
      'kyiv'
    );

    expect(received).toEqual([
      {
        method: 'GET',
        url: '/orders?limit=1',
        headers: expect.objectContaining({
          'x-tenant': 'kyiv',
          authorization: 'Bearer secret-token',
        }),
      },
    ]);
    expect(JSON.parse(stdout)).toEqual({ items: [] });
  });

  it('reports a missing required header without a request', async () => {
    await expect(request('listOrders')).rejects.toThrow(AbortFlowError);

    expect(received).toEqual([]);
    expect(JSON.parse(stderr)).toEqual({
      error: { code: 4, message: 'Missing required flag: --x-tenant' },
    });
  });

  it('sends a request that can change data only with --allow-write', async () => {
    const createOrder = ['createOrder', '--json', '{"customerName":"Ann"}'];

    await expect(request(...createOrder)).rejects.toThrow('Add --allow-write to send it');
    await request(...createOrder, '--dry-run', '-H', 'Authorization: Bearer secret-token');
    expect(received).toEqual([]);
    expect(JSON.parse(stdout)).toMatchObject({
      method: 'POST',
      headers: { Authorization: '***' },
      body: '{"customerName":"Ann"}',
    });

    await request(...createOrder, '--allow-write');
    expect(received).toMatchObject([{ method: 'POST', url: '/orders' }]);
  });

  it('prints the response body of a failed request', async () => {
    await expect(request('getOrderById', 'missing')).rejects.toThrow(AbortFlowError);

    expect(JSON.parse(stderr)).toEqual({
      error: {
        code: 1,
        message: 'Request failed with status 404',
        operationId: 'getOrderById',
        status: 404,
        body: { title: 'Order not found' },
      },
    });
  });

  it('lists the operations', async () => {
    await request('--list');

    expect(stdout).toMatchInlineSnapshot(`
      "{"operationId":"listOrders","method":"GET","path":"/orders","summary":"List all orders"}
      {"operationId":"createOrder","method":"POST","path":"/orders","summary":"Create an order"}
      {"operationId":"getOrderById","method":"GET","path":"/orders/{orderId}","summary":"Get an order"}
      "
    `);
  });

  it('describes an operation with only the components that it uses', async () => {
    await request('createOrder', '--describe');

    const { usage, description } = JSON.parse(stdout);
    expect(usage).toBe('createOrder --json <body>');
    expect(Object.keys(description.paths['/orders'])).toEqual(['post']);
    expect(Object.keys(description.components.schemas)).toEqual(['Order']);
  });

  it('keeps the options that stand before the API', () => {
    expect(
      getOperationArgs(
        [
          'request',
          '--dry-run',
          '--config',
          'redocly.yaml',
          'cafe.yaml',
          'listOrders',
          '--limit=1',
        ],
        'cafe.yaml'
      )
    ).toEqual(['--dry-run', 'listOrders', '--limit=1']);
  });
});

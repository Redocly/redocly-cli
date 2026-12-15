import { once } from 'node:events';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { getParams, runCommandAsync } from '../../helpers.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

let server: Server;
let port: number;
const receivedUrls: string[] = [];

beforeAll(async () => {
  server = createServer((req, res) => {
    receivedUrls.push(req.url ?? '');
    res.writeHead(404, { 'content-type': 'application/problem+json' });
    res.end(JSON.stringify({ type: 'about:blank', title: 'Order not found', status: 404 }));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  port = (server.address() as AddressInfo).port;
});

afterAll(() => {
  server.closeAllConnections();
  server.close();
});

test('should mask the values of password parameters, but not a parameter the operation overrides', async () => {
  const indexEntryPoint = join(process.cwd(), 'packages/cli/lib/index.js');
  const fixturesPath = join(__dirname, 'mask-parameter-secrets.arazzo.yaml');
  const serverUrl = `http://127.0.0.1:${port}`;
  const args = getParams(indexEntryPoint, [
    'respect',
    fixturesPath,
    '--server',
    `cafe-api=${serverUrl}`,
    '--input',
    'orderId=ord_runtime_expression_secret',
    '--input',
    'pin=4321',
    '--verbose',
  ]);

  const result = await runCommandAsync('node', args);

  expect(receivedUrls).toEqual([
    '/orders/ord_path_item_secret',
    '/orders/ord_runtime_expression_secret',
    '/orders/ord_path_item_secret',
    '/orders/ord_path_item_secret?pin=4321',
    '/orders/ord_01h1s5z6vf2mm1mz3hevnn9va7',
  ]);
  expect(result.replaceAll(serverUrl, 'http://127.0.0.1:<port>')).toMatchSnapshot();
}, 60_000);

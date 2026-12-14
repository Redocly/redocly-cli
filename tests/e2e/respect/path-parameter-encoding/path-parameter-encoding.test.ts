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
    res.end(
      JSON.stringify({
        type: 'about:blank',
        title: 'Menu item not found',
        status: 404,
        instance: req.url,
      })
    );
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  port = (server.address() as AddressInfo).port;
});

afterAll(() => {
  server.closeAllConnections();
  server.close();
});

test('should percent-encode a path parameter value, and keep the reserved characters with allowReserved of the operation or x-allowReserved', async () => {
  const indexEntryPoint = join(process.cwd(), 'packages/cli/lib/index.js');
  const fixturesPath = join(__dirname, 'path-parameter-encoding.arazzo.yaml');
  const serverUrl = `http://127.0.0.1:${port}`;
  const args = getParams(indexEntryPoint, [
    'respect',
    fixturesPath,
    '--server',
    `cafe-api=${serverUrl}`,
    '--server',
    `cafe-allow-reserved=${serverUrl}`,
    '--verbose',
  ]);

  const result = await runCommandAsync('node', args);

  expect(receivedUrls).toEqual([
    '/menu-item-images/seasonal%2Ficed%20tea',
    '/menu-item-images/seasonal:iced%2Ftea',
    '/menu-item-images/seasonal:iced%2Ftea',
  ]);
  expect(result.replaceAll(serverUrl, 'http://127.0.0.1:<port>')).toMatchSnapshot();
}, 60_000);

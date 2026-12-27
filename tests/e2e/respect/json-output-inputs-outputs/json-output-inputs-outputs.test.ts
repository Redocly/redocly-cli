import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { getParams, runCommandAsync } from '../../helpers.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

const TIME_KEYS = new Set(['startTime', 'endTime', 'totalTimeMs', 'totalTime', 'time']);

// Times change on every run, and the response headers hold the date of the response,
// so the snapshot keeps only the content type of a response.
function replaceUnstableValues(key: string, value: unknown) {
  if (TIME_KEYS.has(key)) {
    return '<time>';
  }
  if (key === 'response') {
    const response = value as { headers: Record<string, string> };
    return { ...response, headers: { 'content-type': response.headers['content-type'] } };
  }
  return value;
}

let server: Server;
let port: number;
let isMissingOrderAnswered = false;

beforeAll(async () => {
  server = createServer((req, res) => {
    const order = { id: 'ord_secret_01', customerName: 'Mary Ann', status: 'placed' };
    if (req.method === 'POST' && req.url === '/orders') {
      res.writeHead(201, { 'content-type': 'application/json' });
      res.end(JSON.stringify(order));
    } else if (req.url === '/orders/ord_secret_01') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(order));
    } else if (req.url === '/orders/ord_missing' && !isMissingOrderAnswered) {
      isMissingOrderAnswered = true;
      res.writeHead(404, { 'content-type': 'application/problem+json' });
      res.end(JSON.stringify({ type: 'about:blank', title: 'Order not found', status: 404 }));
    } else {
      // the retry of the missing order gets a closed connection
      req.socket.destroy();
    }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  port = (server.address() as AddressInfo).port;
});

afterAll(() => {
  server.closeAllConnections();
  server.close();
});

test('should write the inputs and outputs of workflows and steps to the --json-output file, with secrets masked', async () => {
  const indexEntryPoint = join(process.cwd(), 'packages/cli/lib/index.js');
  const outputDir = mkdtempSync(join(tmpdir(), 'respect-json-output-inputs-outputs-'));
  const jsonOutputPath = join(outputDir, 'logs.json');
  const serverUrl = `http://127.0.0.1:${port}`;

  try {
    const args = getParams(indexEntryPoint, [
      'respect',
      'json-output-inputs-outputs.arazzo.yaml',
      '--workflow',
      'place-order',
      '--workflow',
      'retry-order-lookup',
      '--server',
      `cafe-api=${serverUrl}`,
      '--input',
      'paymentPin=987654',
      '--json-output',
      jsonOutputPath,
    ]);
    await runCommandAsync('node', args, {
      testPath: __dirname,
      env: { CAFE_API_TOKEN: 'cafe-api-token-from-env' },
    });

    const jsonLogs = readFileSync(jsonOutputPath, 'utf-8').replaceAll(
      serverUrl,
      'http://127.0.0.1:<port>'
    );
    expect(JSON.stringify(JSON.parse(jsonLogs), replaceUnstableValues, 2)).toMatchSnapshot();
  } finally {
    rmSync(outputDir, { recursive: true, force: true });
  }
}, 60_000);

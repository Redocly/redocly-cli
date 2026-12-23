import { once } from 'node:events';
import { cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { cleanupOutput, getCommandOutput, getParams, runCommandAsync } from '../helpers.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const indexEntryPoint = join(process.cwd(), 'packages/cli/lib/index.js');

describe('generate-arazzo', () => {
  const folderPath = __dirname;

  test('reports a missing description file without a stack trace', async () => {
    const testPath = join(folderPath, 'missing-description');
    const args = getParams(indexEntryPoint, ['generate-arazzo', 'missing.yaml']);
    const result = getCommandOutput(args, { testPath });
    await expect(cleanupOutput(result)).toMatchFileSnapshot(join(testPath, 'snapshot.txt'));
  });

  test('generates an operationPath that Respect resolves for a path with several segments', async () => {
    const fixturePath = join(folderPath, 'path-with-several-segments');
    const testPath = mkdtempSync(join(tmpdir(), 'generate-arazzo-'));
    cpSync(join(fixturePath, 'cafe.yaml'), join(testPath, 'cafe.yaml'));

    const receivedRequests: string[] = [];
    const server = createServer((req, res) => {
      receivedRequests.push(`${req.method} ${req.url}`);
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ id: 'ord_01h1s5z6vf2mm1mz3hevnn9va7', status: 'placed' }));
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const { port } = server.address() as AddressInfo;

    try {
      getCommandOutput(getParams(indexEntryPoint, ['generate-arazzo', 'cafe.yaml']), { testPath });
      const generatedArazzo = readFileSync(join(testPath, 'auto-generated.arazzo.yaml'), 'utf8');
      await expect(generatedArazzo).toMatchFileSnapshot(join(fixturePath, 'snapshot.arazzo.yaml'));

      const respectOutput = await runCommandAsync(
        'node',
        getParams(indexEntryPoint, [
          'respect',
          'auto-generated.arazzo.yaml',
          '--server',
          `cafe=http://127.0.0.1:${port}`,
        ]),
        { testPath }
      );
      expect(receivedRequests).toEqual(['GET /orders/ord_01h1s5z6vf2mm1mz3hevnn9va7']);
      await expect(respectOutput).toMatchFileSnapshot(join(fixturePath, 'respect-output.txt'));
    } finally {
      server.close();
      rmSync(testPath, { recursive: true, force: true });
    }
  }, 60_000);
});

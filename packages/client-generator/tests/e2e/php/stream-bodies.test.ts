import { generateClient } from '@redocly/client-generator';
import { readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

import { copyConsumer, readDescription, writeGeneratedFiles } from '../helpers/helpers.js';
import type { MockServer } from '../helpers/mock-server.js';
import {
  BINARY_B64,
  octetStream,
  replayableRows,
  runProgram,
  sized,
  startStreamServer,
  streamConsumer,
  streamFixture,
  streamRows,
  wireRows,
} from '../shared/stream-bodies/stream-bodies.js';

describe('generate-client stream bodies, PHP', () => {
  let server: MockServer;
  let workDir = '';

  beforeAll(async () => {
    workDir = copyConsumer(streamConsumer);
    writeGeneratedFiles(
      join(workDir, 'client'),
      await generateClient({
        api: await readDescription(streamFixture),
        outputFileName: 'client.ts',
        generators: ['php'],
      })
    );
    server = await startStreamServer();
  });

  afterAll(async () => {
    await server.close();
    rmSync(workDir, { recursive: true, force: true });
  });

  it('a stream resource passes through once, chunked without fstat, and a string keeps the retry policy', async () => {
    await runProgram('php', [join(workDir, 'smoke.php'), server.url], 'PHP_SMOKE_OK', workDir);

    expect(wireRows(server.requests)).toEqual([
      ...streamRows(sized),
      ...replayableRows,
      {
        method: 'PUT',
        url: '/uploads/nostat',
        contentTypes: octetStream,
        transferEncoding: 'chunked',
        body: BINARY_B64,
      },
    ]);
    expect(server.handlerErrors).toEqual([]);
  });

  it('hands an untyped body to the runtime helpers, which also encode an array', () => {
    // The smoke sends only streams and strings, so the helper calls are checked in the source.
    const source = readFileSync(join(workDir, 'client/client.php'), 'utf-8');
    expect(source).toContain('[$_contentType, $_encoded] = multipartBody($body);');
    expect(source).toContain("'body' => binaryBody($body)");
  });
});

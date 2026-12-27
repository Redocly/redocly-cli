import { generateClient } from '@redocly/client-generator';
import { readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

import { copyConsumer, readDescription, writeGeneratedFiles } from '../helpers/helpers.js';
import type { MockServer } from '../helpers/mock-server.js';
import {
  replayableRows,
  runProgram,
  sized,
  startStreamServer,
  streamConsumer,
  streamFixture,
  streamRows,
  wireRows,
} from '../shared/stream-bodies/stream-bodies.js';

describe('generate-client stream bodies, Python', () => {
  let server: MockServer;
  let workDir = '';

  beforeAll(async () => {
    workDir = copyConsumer(streamConsumer);
    writeGeneratedFiles(
      join(workDir, 'client'),
      await generateClient({
        api: await readDescription(streamFixture),
        outputFileName: 'client.ts',
        generators: ['python'],
      })
    );
    server = await startStreamServer();
  });

  afterAll(async () => {
    await server.close();
    rmSync(workDir, { recursive: true, force: true });
  });

  it('a file-like object passes through once and bytes keep the retry policy', async () => {
    await runProgram(
      'python3',
      [join(workDir, 'smoke.py'), server.url],
      'PYTHON_SMOKE_OK',
      workDir
    );

    expect(wireRows(server.requests)).toEqual([...streamRows(sized), ...replayableRows]);
    expect(server.handlerErrors).toEqual([]);
  });

  it('hands an untyped multipart body to the runtime helper, which also encodes a dict', () => {
    // The smoke sends only file-like objects and bytes, so the helper call is checked in the source.
    const source = readFileSync(join(workDir, 'client/client.py'), 'utf-8');
    expect(source).toContain('**multipart_arguments(body)');
  });
});

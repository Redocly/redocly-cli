/**
 * Tests typed multipart bodies: the generated client takes a typed object
 * and serializes it to `FormData` via the runtime's multipart capability — binary→Blob,
 * arrays→repeated fields, objects→JSON parts. We inject a fake `fetch` and inspect the
 * FormData it actually sent.
 */

import { generateClient } from '@redocly/client-generator';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  copyConsumer,
  expectStrictTscPasses,
  readDescription,
  runConsumer,
  writeGeneratedFiles,
} from '../../helpers/helpers.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

const spec = join(__dirname, 'openapi.yaml');

describe('generate-client typed multipart body', () => {
  let dir = '';

  beforeAll(async () => {
    dir = copyConsumer(join(__dirname, 'consumer'));
    writeGeneratedFiles(
      dir,
      await generateClient({ api: await readDescription(spec), outputFileName: 'client.ts' })
    );
  });

  afterAll(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('types the fields (binary→Blob) and serializes the object to FormData', async () => {
    const result = (await runConsumer(join(dir, 'typed-fields.ts'))) as Record<string, unknown>;

    expect(result.isFormData).toBe(true);
    expect(result.orgId).toBe('org_1');
    expect(result.fileIsBlob).toBe(true);
    expect(result.tags).toEqual(['a', 'b']); // array → one field per item
    expect(result.meta).toBe('{"k":"v"}'); // nested object → JSON part
  });

  it('serializes the multipart body AFTER onRequest, so middleware can mutate it', async () => {
    const result = (await runConsumer(join(dir, 'mutate-in-on-request.ts'))) as Record<
      string,
      unknown
    >;

    expect(result.isFormData).toBe(true);
    expect(result.orgId).toBe('mutated');
  });

  it('compiles in split output (multipart serialization lives in the embedded runtime)', async () => {
    const splitDir = mkdtempSync(join(tmpdir(), 'ots-multipart-split-'));
    try {
      writeGeneratedFiles(
        splitDir,
        await generateClient({
          api: await readDescription(spec),
          outputFileName: 'client.ts',
          outputMode: 'split',
        })
      );
      expectStrictTscPasses(splitDir);
    } finally {
      rmSync(splitDir, { recursive: true, force: true });
    }
  });
});

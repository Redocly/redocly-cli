import { generateClient } from '@redocly/client-generator';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  copyConsumer,
  expectTscPasses,
  readDescription,
  writeGeneratedFiles,
} from '../../helpers/helpers.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

describe('generate-client zod generator', () => {
  let dir = '';

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('emits a *.zod.ts module that strict-tsc-checks against real zod and agrees with the sdk types', async () => {
    dir = copyConsumer(join(__dirname, 'consumer'));
    const out = join(dir, 'client.ts');
    const zodOut = join(dir, 'client.zod.ts');

    writeGeneratedFiles(
      dirname(out),
      await generateClient({
        api: await readDescription(join(__dirname, '../../fixtures', 'cafe.yaml')),
        outputFileName: basename(out),
        generators: ['typescript', 'zod'],
      })
    );

    // Both the sdk client and the standalone zod module are produced.
    expect(existsSync(out)).toBe(true);
    expect(existsSync(zodOut)).toBe(true);

    const zodSource = readFileSync(zodOut, 'utf-8');
    expect(zodSource).toContain('import { z } from "zod/v4"');
    expect(zodSource).toContain('export const PageSchema = z.object(');

    // strict-tsc the emitted zod module against REAL zod, plus the schema ↔ type
    // agreement check in consumer/check.ts.
    expectTscPasses(['-p', join(dir, 'tsconfig.check.json')]);
  });

  it('the zod module compiles when the client types dates as Date', async () => {
    dir = copyConsumer(join(__dirname, 'consumer'));
    writeGeneratedFiles(
      dir,
      await generateClient({
        api: await readDescription(join(__dirname, '../../fixtures', 'cafe.yaml')),
        outputFileName: 'client.ts',
        generators: ['typescript', 'zod'],
        dateType: 'Date',
      })
    );

    expectTscPasses(['-p', join(dir, 'tsconfig.check.json')]);
  });

  it('imports the client types with the configured extension', async () => {
    dir = copyConsumer(join(__dirname, 'consumer'));
    writeGeneratedFiles(
      dir,
      await generateClient({
        api: await readDescription(join(__dirname, 'openapi.yaml')),
        outputFileName: 'client.ts',
        generators: ['typescript', 'zod'],
        importExt: 'ts',
      })
    );

    expect(readFileSync(join(dir, 'client.zod.ts'), 'utf-8')).toContain(
      'import type * as Sdk from "./client.ts";'
    );
  });

  it('zodValidation middleware validates requests before the wire and JSON responses after it', async () => {
    dir = copyConsumer(join(__dirname, 'consumer'));
    writeGeneratedFiles(
      dir,
      await generateClient({
        api: await readDescription(join(__dirname, 'openapi.yaml')),
        outputFileName: 'client.ts',
        generators: ['typescript', 'zod'],
      })
    );

    expectTscPasses(['-p', join(dir, 'tsconfig.driver.json')], dir);
    expectTscPasses(['-p', join(dir, 'tsconfig.exact.json')]);

    const run = spawnSync('node', ['driver.js'], { cwd: dir, encoding: 'utf-8' });
    expect(run.status, run.stderr).toBe(0);
    expect(JSON.parse(run.stdout)).toEqual([
      'recursive:b:true:true',
      'chain:end',
      'request-rejected:request:calls=0',
      'union-rejected:card|iban',
      'drink-rejected:volume',
      'drink-rejected:category',
      'response-off-passes',
      'response-rejected:response',
      'valid:o2',
      'schema-less-ok',
      'warned:id',
      'warn-call-succeeded',
      'stripped:{"name":"s","quantity":1}',
      'order-tree:saved:{"items":[{"name":"parent","children":[{"name":"child"}]},"note"]}',
      'order-tree-response-rejected:true',
    ]);
  });
});

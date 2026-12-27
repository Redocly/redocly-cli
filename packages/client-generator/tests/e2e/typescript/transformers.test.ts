// Tests the `transformers` generator paired with the sdk option `dateType: 'Date'`:
//
//  - TYPE-CHECK: the sdk types `Date` for date fields and the transformers module has
//    `transform<Name>` with `new Date(`. Strict `tsc` over `client.ts` +
//    `client.transformers.ts` TOGETHER proves that each generated
//    `transform<Name>(data: <Name>): <Name>` type-checks against the Date-typed
//    sdk schema (incl. the union-ref guarded-cast and the collection write-backs).
//
//  - RUNTIME: dynamic-`import()` the generated `client.transformers.ts` (its only import of
//    `./client.js` is `import type`, erased at runtime — no sdk needed at runtime). Call
//    `transformPet` on WIRE data and assert the date positions became `Date` instances:
//    top-level scalar, array elements, and the ref'd nested date (proving composition +
//    write-back at runtime).
//
//  - DEFAULT UNCHANGED: without `dateType: 'Date'` the sdk date field stays
//    typed `string` (the byte-identical default).

import { generateClient } from '@redocly/client-generator';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { expectStrictTscPasses, readDescription, writeGeneratedFiles } from '../helpers/helpers.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const fixture = join(__dirname, '../fixtures', 'transformers.yaml');

describe('generate-client transformers generator', () => {
  let dir = '';

  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), 'ots-transformers-'));
    writeGeneratedFiles(
      dir,
      await generateClient({
        api: await readDescription(fixture),
        outputFileName: 'client.ts',
        generators: ['typescript', 'transformers'],
        dateType: 'Date',
      })
    );
  });

  afterAll(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('emits Date-typed sdk + a transformers module that strict-tsc-checks together', () => {
    const sdkFile = join(dir, 'client.ts');
    const transformersFile = join(dir, 'client.transformers.ts');
    expect(existsSync(sdkFile)).toBe(true);
    expect(existsSync(transformersFile)).toBe(true);

    // The sdk emits `Date` (not `string`) for the date-time field under `dateType: 'Date'`.
    const sdkSource = readFileSync(sdkFile, 'utf-8');
    expect(sdkSource).toContain('createdAt?: Date;');

    // The transformers module: a type-only import, the transform fn, and `new Date(`.
    const transformersSource = readFileSync(transformersFile, 'utf-8');
    expect(transformersSource).toContain('import type {');
    expect(transformersSource).toContain('export const transformPet');
    expect(transformersSource).toContain('new Date(');

    // A transform takes the responses of a schema with a write-only property, which
    // leave that property out.
    writeFileSync(
      join(dir, 'consumer.ts'),
      [
        "import { client } from './client.js';",
        "import { transformCustomer } from './client.transformers.js';",
        'export async function load() {',
        "  const body = { email: 'ada@example.com', password: 'correct horse' };",
        '  const created = transformCustomer(await client.createCustomer({ body }));',
        '  const listed = (await client.listCustomers()).map(transformCustomer);',
        '  return { created, listed };',
        '}',
      ].join('\n'),
      'utf-8'
    );

    // strict-tsc the sdk + transformers TOGETHER: proves transform<Name>(data:
    // <Name>): <Name> type-checks against the Date-typed sdk schema.
    expectStrictTscPasses(dir, ['client.ts', 'client.transformers.ts', 'consumer.ts']);
  });

  it('transformPet converts top-level, array, and ref nested dates at runtime', async () => {
    const transformers = await import(join(dir, 'client.transformers.ts'));

    const result = transformers.transformPet({
      id: 1,
      name: 'rex',
      createdAt: '2020-01-02T03:04:05Z',
      dates: ['2021-01-01T00:00:00Z', '2022-02-02T00:00:00Z'],
      owner: { name: 'sam', since: '2019-06-01' },
    });

    // Top-level scalar.
    expect(result.createdAt).toBeInstanceOf(Date);
    expect((result.createdAt as Date).toISOString()).toBe('2020-01-02T03:04:05.000Z');
    // Array elements (write-back via map).
    expect(result.dates).toHaveLength(2);
    for (const date of result.dates) {
      expect(date).toBeInstanceOf(Date);
    }
    // Ref'd nested date (composition: transformPet -> transformOwner).
    expect(result.owner.since).toBeInstanceOf(Date);
  });

  it("without dateType: 'Date' the sdk date field stays typed string (default)", async () => {
    const defaultDir = mkdtempSync(join(tmpdir(), 'ots-transformers-default-'));
    try {
      const out = join(defaultDir, 'client.ts');
      writeGeneratedFiles(
        dirname(out),
        await generateClient({
          api: await readDescription(fixture),
          outputFileName: basename(out),
          generators: ['typescript'],
        })
      );
      expect(readFileSync(out, 'utf-8')).toContain('createdAt?: string;');
    } finally {
      rmSync(defaultDir, { recursive: true, force: true });
    }
  });
});

/**
 * Tests the `mock` generator. We generate `typescript,mock` into a temp dir,
 * then run a real consumer (via tsx) that installs the emitted MSW handlers into
 * `setupServer` and calls a generated client operation whose native `fetch` MSW
 * intercepts. With `onUnhandledRequest: 'error'`, a resolved call proves interception
 * (an unmocked call would throw). The static response is deterministic (from the
 * sampler), so we assert exact field values.
 */

import { generateClient } from '@redocly/client-generator';
import { readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  copyConsumer,
  expectStrictTscPasses,
  expectTscPasses,
  readDescription,
  runConsumer,
  writeGeneratedFiles,
} from '../../helpers/helpers.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const fixture = join(__dirname, '../../fixtures/base.yaml');
// A date-bearing fixture for the `dateType: 'Date'` case (mock + transformers).
const dateFixture = join(__dirname, '../../fixtures/transformers.yaml');

describe('mock generator — generated client through MSW', () => {
  let dir = '';
  beforeAll(async () => {
    dir = copyConsumer(join(__dirname, 'consumer'));
    writeGeneratedFiles(
      dir,
      await generateClient({
        api: await readDescription(fixture),
        outputFileName: 'client.ts',
        generators: ['typescript', 'mock'],
      })
    );
  });
  afterAll(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  test('handlers installed in setupServer intercept the generated fetch and return static data', async () => {
    const result = (await runConsumer(join(dir, 'msw-handlers.ts'))) as {
      ok: boolean;
      id: number;
      name: string;
    };

    // Deterministic sampler output for the Pet schema in base.yaml.
    expect(result.ok).toBe(true);
    expect(result.id).toBe(0);
    expect(result.name).toBe('string');
  });

  test('the generated client + mocks type-check together under strict mode', () => {
    expectStrictTscPasses(dir, ['client.ts', 'client.mocks.ts']);
  });
});

describe("mock generator — mock + transformers + dateType: 'Date' compile together", () => {
  let dir = '';
  beforeAll(async () => {
    dir = copyConsumer(join(__dirname, 'consumer'));
    // transformers REQUIRES `dateType: 'Date'`; the sdk then types date fields `Date`,
    // so the mock sampler must bake `new Date(...)` to type-check.
    writeGeneratedFiles(
      dir,
      await generateClient({
        api: await readDescription(dateFixture),
        outputFileName: 'client.ts',
        generators: ['typescript', 'mock', 'transformers'],
        dateType: 'Date',
      })
    );
  });
  afterAll(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  test('strict-tsc-checks client + mocks + transformers together with 0 errors', () => {
    expectStrictTscPasses(dir, ['client.ts', 'client.mocks.ts', 'client.transformers.ts']);
  });
});

describe('mock generator — faker mode strict-tsc-checks against real @faker-js/faker', () => {
  let dir = '';
  beforeAll(async () => {
    dir = copyConsumer(join(__dirname, 'consumer'));
    writeGeneratedFiles(
      dir,
      await generateClient({
        api: await readDescription(fixture),
        outputFileName: 'client.ts',
        generators: ['typescript', 'mock'],
        mockData: 'faker',
        mockSeed: 42,
      })
    );
  });
  afterAll(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  test('emits the faker import, faker calls, and a seed pin', () => {
    const source = readFileSync(join(dir, 'client.mocks.ts'), 'utf-8');
    expect(source).toContain("import { faker } from '@faker-js/faker';");
    expect(source).toMatch(/faker\.(number|lorem|datatype|string|internet|helpers)\./);
    expect(source).toContain('faker.seed(42);');
  });

  test('the faker-mode client + mocks strict-tsc-check against real faker with 0 errors', () => {
    // tsconfig.faker.json checks the faker calls against the real @faker-js/faker,
    // which resolves through the linked node_modules.
    expectTscPasses(['-p', join(dir, 'tsconfig.faker.json')], dir);
  });
});

describe('mock generator — the mocks satisfy the zod schemas of the same description', () => {
  const dirs: string[] = [];
  afterAll(() => {
    for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
  });

  test.each(['cafe.yaml', 'base.yaml', 'pagination.yaml'])(
    '%s: factories and default handlers pass validation',
    async (name) => {
      const dir = copyConsumer(join(__dirname, 'consumer'));
      dirs.push(dir);
      writeGeneratedFiles(
        dir,
        await generateClient({
          api: await readDescription(join(__dirname, '../../fixtures', name)),
          outputFileName: 'client.ts',
          generators: ['typescript', 'zod', 'mock'],
        })
      );
      expect(await runConsumer(join(dir, 'zod-validation.ts'))).toEqual([]);
    }
  );

  test('pages() over the default cursor and body-link handlers yields exactly one page', async () => {
    const dir = copyConsumer(join(__dirname, 'consumer'));
    dirs.push(dir);
    writeGeneratedFiles(
      dir,
      await generateClient({
        api: await readDescription(join(__dirname, '../../fixtures/pagination.yaml')),
        outputFileName: 'client.ts',
        generators: ['typescript', 'mock'],
      })
    );
    expect(await runConsumer(join(dir, 'pagination-pages.ts'))).toEqual({
      orders: 1,
      receipts: 1,
    });
  });

  test('items() over an offset handler with an override yields the override items once', async () => {
    const dir = copyConsumer(join(__dirname, 'consumer'));
    dirs.push(dir);
    writeGeneratedFiles(
      dir,
      await generateClient({
        api: await readDescription(join(__dirname, 'offset-menu.yaml')),
        outputFileName: 'client.ts',
        generators: ['typescript', 'mock'],
      })
    );
    expect(await runConsumer(join(dir, 'offset-override.ts'))).toEqual(['Latte']);
  });
});

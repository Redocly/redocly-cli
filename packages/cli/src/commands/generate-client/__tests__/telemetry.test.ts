import { BUILTIN_GENERATOR_NAMES as registeredGeneratorNames } from '@redocly/client-generator';
import { createConfig, logger, type RawUniversalConfig } from '@redocly/openapi-core';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { EJECTABLE, FRAMEWORK_VARIANTS } from '../../eject-generator.js';
import { handleGenerateClient } from '../index.js';
import {
  BUILTIN_GENERATOR_NAMES,
  collectToolkitImports,
  describeGeneratorUsage,
  errorCategoryOf,
  generateClientTelemetry,
  readEjectedOrigin,
  type GenerateClientErrorCategory,
} from '../telemetry.js';
import type { GenerateClientCommandArgv } from '../types.js';

const cafe = fileURLToPath(new URL('../../../../../../resources/cafe.yaml', import.meta.url));
const museum = fileURLToPath(new URL('../../../../../../resources/museum.yaml', import.meta.url));

describe('collectToolkitImports', () => {
  it('returns only OUR helper names from client-generator imports — never user identifiers', () => {
    const source = [
      "import { flattenAllOf, Printer, mySecretHelper } from '@redocly/client-generator';",
      "import { printStatements } from '@redocly/client-generator/generate';",
      "import { internalThing } from './our-private-module.js';",
    ].join('\n');
    expect(collectToolkitImports(source, ['flattenAllOf', 'Printer', 'printStatements'])).toEqual([
      'flattenAllOf',
      'Printer',
      'printStatements',
    ]);
  });

  it('handles aliased and type-only named imports', () => {
    const source =
      "import { type flattenAllOf, Printer as Writer } from '@redocly/client-generator';";
    expect(collectToolkitImports(source, ['flattenAllOf', 'Printer'])).toEqual([
      'flattenAllOf',
      'Printer',
    ]);
  });
});

describe('the error category of a failed run', () => {
  let dir = '';

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'generate-client-telemetry-'));
    delete generateClientTelemetry.generate_client_error_category;
    // The command prints its progress through the logger.
    vi.spyOn(logger, 'info').mockImplementation(() => {});
    vi.spyOn(logger, 'error').mockImplementation(() => {});
    vi.spyOn(logger, 'output').mockImplementation(() => {});
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  // The category comes from the text of the error, so each test fails the command itself.
  async function categoryOfFailure(
    argv: GenerateClientCommandArgv,
    rawConfig: RawUniversalConfig = {}
  ): Promise<GenerateClientErrorCategory | undefined> {
    await handleGenerateClient({
      argv,
      config: await createConfig(rawConfig),
      version: '0.0.0',
    }).catch(() => undefined);
    return generateClientTelemetry.generate_client_error_category;
  }

  it('is `output-for-many-apis` for --output without an <api>', async () => {
    expect(await categoryOfFailure({ output: join(dir, 'client.ts') })).toBe(
      'output-for-many-apis'
    );
  });

  it('is `no-api` when no API of the configuration asks for a client', async () => {
    expect(await categoryOfFailure({})).toBe('no-api');
  });

  it('is `output-extension` for an output that is not a .ts file', async () => {
    expect(await categoryOfFailure({ api: cafe, output: join(dir, 'client.js') })).toBe(
      'output-extension'
    );
  });

  it('is `server-url` for a server URL that is not http(s)', async () => {
    expect(
      await categoryOfFailure({
        api: cafe,
        output: join(dir, 'client.ts'),
        'server-url': 'ftp://cafe.example.com',
      })
    ).toBe('server-url');
  });

  it('is `output-conflict` for two APIs with different descriptions and one output', async () => {
    const clientOutput = join(dir, 'client.ts');

    expect(
      await categoryOfFailure(
        {},
        { apis: { cafe: { root: cafe, clientOutput }, museum: { root: museum, clientOutput } } }
      )
    ).toBe('output-conflict');
  });

  it('is `pagination` for a pagination rule that does not fit its operation', async () => {
    const rule = { style: 'cursor', cursorParam: 'after', nextCursor: '/next', items: '/rows' };

    expect(
      await categoryOfFailure(
        { api: cafe, output: join(dir, 'client.ts') },
        { client: { pagination: { operations: { listMenuItems: rule } } } }
      )
    ).toBe('pagination');
  });

  it('is `generator-load` for a custom generator that cannot be imported', async () => {
    expect(
      await categoryOfFailure({
        api: cafe,
        output: join(dir, 'client.ts'),
        generator: [join(dir, 'missing-generator.mjs')],
      })
    ).toBe('generator-load');
  });

  it('is `generator-run` for a generator that throws', async () => {
    writeFileSync(
      join(dir, 'failing-generator.mjs'),
      "export default { name: 'failing', run() { throw new Error('boom'); } };\n",
      'utf-8'
    );

    expect(
      await categoryOfFailure({
        api: cafe,
        output: join(dir, 'client.ts'),
        generator: [join(dir, 'failing-generator.mjs')],
      })
    ).toBe('generator-run');
  });

  it('is `not-supported` for an option that a selected generator does not support', async () => {
    expect(
      await categoryOfFailure({
        api: cafe,
        output: join(dir, 'client.ts'),
        generator: ['cli'],
        'error-mode': 'result',
      })
    ).toBe('not-supported');
  });

  it('is `not-supported` for the renamed `sdk` generator', async () => {
    expect(
      await categoryOfFailure({
        api: cafe,
        output: join(dir, 'client.ts'),
        generator: ['sdk'],
      })
    ).toBe('not-supported');
  });

  it('is `generator-load` for a generator module without a generator export', async () => {
    const invalidGenerator = join(dir, 'no-export.mjs');
    writeFileSync(invalidGenerator, 'export const unrelated = 42;\n', 'utf-8');

    expect(
      await categoryOfFailure({
        api: cafe,
        output: join(dir, 'client.ts'),
        generator: [invalidGenerator],
      })
    ).toBe('generator-load');
  });

  it('is `description` for an invalid API description', async () => {
    const invalidApi = join(dir, 'invalid.yaml');
    writeFileSync(
      invalidApi,
      [
        'openapi: 3.1.0',
        'info: { title: Bad, version: 1.0.0 }',
        'paths:',
        '  /ping:',
        '    get:',
        '      operationId: ping',
        '      parameters: none',
        "      responses: { '200': { description: OK } }",
      ].join('\n'),
      'utf-8'
    );

    expect(
      await categoryOfFailure({
        api: invalidApi,
        output: join(dir, 'client.ts'),
      })
    ).toBe('description');
  });

  it('maps cliOutput errors to `output-extension` and `output-conflict`', () => {
    expect(
      errorCategoryOf('client.cliOutput must point at a TypeScript file (ending in .ts).')
    ).toBe('output-extension');
    expect(
      errorCategoryOf('client.cliOutput resolves to a file this run generated: /out/shop.cli.ts.')
    ).toBe('output-conflict');
  });

  it('is `other` for a message that no category matches', () => {
    expect(errorCategoryOf('An error without a category')).toBe('other');
  });
});

describe('BUILTIN_GENERATOR_NAMES', () => {
  // Every built-in ships as a vendorable asset, so EJECTABLE plus the framework variants
  // is the full set. A built-in missing here is counted as a custom generator and its
  // ejected provenance header is ignored.
  it('covers every built-in', () => {
    const builtins = [...EJECTABLE, ...FRAMEWORK_VARIANTS.keys()].sort();
    expect([...BUILTIN_GENERATOR_NAMES].sort()).toEqual(builtins);
  });

  it('matches the generator registry, so a new built-in cannot skip eject or telemetry', () => {
    expect([...BUILTIN_GENERATOR_NAMES].sort()).toEqual([...registeredGeneratorNames].sort());
  });
});

describe('describeGeneratorUsage', () => {
  it('counts a custom generator that two APIs share once, and reads what it imports from us', () => {
    const dir = mkdtempSync(join(tmpdir(), 'generate-client-telemetry-'));
    try {
      const ejectedGenerator = join(dir, 'php.mjs');
      writeFileSync(
        ejectedGenerator,
        '// Ejected from @redocly/client-generator@0.3.0 — the built-in "php" generator.\n' +
          "import { Printer } from '@redocly/client-generator';\n",
        'utf-8'
      );

      const usage = describeGeneratorUsage(
        [
          ['typescript', ejectedGenerator],
          ['typescript', ejectedGenerator],
        ],
        ['Printer']
      );

      expect(usage).toEqual({
        generate_client_builtin_generators: ['typescript'],
        generate_client_custom_generators_count: 1,
        generate_client_toolkit_imports: ['Printer'],
        generate_client_ejected_generators: ['php@0.3.0'],
      });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('names the typescript generator for an API that selects no generator', () => {
    expect(describeGeneratorUsage([[]], []).generate_client_builtin_generators).toEqual([
      'typescript',
    ]);
  });
});

describe('readEjectedOrigin', () => {
  it('reads OUR provenance header — an allowlisted name and version, nothing user-authored', () => {
    const source =
      '// Ejected from @redocly/client-generator@0.2.0 — the built-in "php" generator.\n// rest…';
    expect(readEjectedOrigin(source)).toBe('php@0.2.0');
  });

  it('returns undefined for non-ejected files and non-allowlisted names', () => {
    expect(readEjectedOrigin('export default { name: "mine", run() {} }')).toBeUndefined();
    expect(
      readEjectedOrigin(
        '// Ejected from @redocly/client-generator@0.2.0 — the built-in "evil()" generator.'
      )
    ).toBeUndefined();
  });
});

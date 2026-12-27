import { generateClient } from '@redocly/client-generator';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  copyConsumer,
  readDescription,
  runCommand,
  writeGeneratedFiles,
} from '../helpers/helpers.js';
import { MockServer } from '../helpers/mock-server.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const fixture = join(__dirname, '../fixtures/base.yaml');
let workDir = '';
let generatedFile = '';

let server: MockServer;

/** Run smoke.php against the mock server; `phpFlags` go in front, `smokeArgs` after the URL. */
async function expectSmokePasses(phpFlags: string[], smokeArgs: string[] = []): Promise<void> {
  const result = await runCommand('php', [
    ...phpFlags,
    join(workDir, 'smoke.php'),
    server.url,
    ...smokeArgs,
  ]);
  expect(result.status, `stdout:\n${result.stdout}\nstderr:\n${result.stderr}`).toBe(0);
  expect(result.stdout).toContain('PHP_SMOKE_OK');
  expect(server.handlerErrors).toEqual([]);
}

describe('generate-client php generator, base.yaml against the mock server', () => {
  beforeAll(async () => {
    server = await MockServer.start(fixture);
    workDir = copyConsumer(join(__dirname, 'consumer'));
    generatedFile = join(workDir, 'client/client.php');
    writeGeneratedFiles(
      join(workDir, 'client'),
      await generateClient({
        api: await readDescription(fixture),
        outputFileName: 'client.ts',
        generators: ['php'],
      })
    );
  });

  afterAll(async () => {
    await server.close();
    rmSync(workDir, { recursive: true, force: true });
  });

  it('the generated client parses and declares (php -l + require)', () => {
    const lint = spawnSync('php', ['-l', generatedFile], { encoding: 'utf-8' });
    expect(lint.status, `${lint.stdout}\n${lint.stderr}`).toBe(0);
    const declare = spawnSync('php', ['-r', `require '${generatedFile}'; echo 'DECLARED';`], {
      encoding: 'utf-8',
    });
    expect(declare.status, `${declare.stdout}\n${declare.stderr}`).toBe(0);
    expect(declare.stdout).toContain('DECLARED');
  });

  // The generated file lands in the user's own project, so it must pass static analysis
  // there too. Level 5 checks types, calls, and dead code; level 6 and up would ask for
  // the element type of every `array` in every signature.
  it('the generated client passes PHPStan level 5', () => {
    const result = spawnSync(
      'phpstan',
      ['analyse', '--no-progress', '--level=5', '--memory-limit=1G', generatedFile],
      { encoding: 'utf-8' }
    );
    expect(result.status, `${result.stdout}\n${result.stderr}`).toBe(0);
  });

  it('the smoke runs real HTTP: hydration, bodies, ApiError', async () => {
    await expectSmokePasses([]);
  });

  it('the smoke still passes when OPcache has preloaded the client', async () => {
    // opcache.preload keeps classes and functions in shared memory but drops file-level
    // constants, and the autoloader never includes the file again once Client exists.
    // The smoke checks that the preload really happened, so this cannot pass vacuously.
    await expectSmokePasses(
      ['-d', 'opcache.enable_cli=1', '-d', `opcache.preload=${join(workDir, 'preload.php')}`],
      ['preloaded']
    );
  });
});

describe('generate-client php generator, parameter names an SDK cannot take literally', () => {
  let dir: string;

  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), 'php-repeated-'));
    writeGeneratedFiles(
      dir,
      await generateClient({
        api: await readDescription(join(__dirname, '../fixtures/repeated-params.yaml')),
        outputFileName: 'client.ts',
        generators: ['php'],
      })
    );
  });

  afterAll(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('renames the repeat, keeps the wire name, and still parses', () => {
    const source = readFileSync(join(dir, 'client.php'), 'utf-8');
    // `id` in the path and in the query: PHP rejects a redefined parameter outright.
    expect(source).toContain('public function getThing(string $id, ?int $id2 = null');
    // A parameter named after one of the signature's own arguments moves aside too.
    expect(source).toContain('public function makeThing(string $body2, string $ctx, Thing $body');
    // The request is unchanged: the query keys keep the wire names.
    expect(source).toContain("$_query['id'] = $id2;");
    const lint = spawnSync('php', ['-l', join(dir, 'client.php')], { encoding: 'utf-8' });
    expect(lint.status, `${lint.stdout}\n${lint.stderr}`).toBe(0);
  });
});

describe('generate-client php generator, an enum as a path parameter', () => {
  const spec = join(__dirname, '../fixtures/enum-path-param.yaml');
  let dir: string;

  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), 'php-enum-path-'));
    writeGeneratedFiles(
      dir,
      await generateClient({
        api: await readDescription(spec),
        outputFileName: 'client.ts',
        generators: ['php'],
      })
    );
  });

  afterAll(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('sends the value of the enum in the path', async () => {
    const server = await MockServer.start(spec, {
      handlers: {
        getTable: () => ({ status: 200, body: { number: 25 } }),
      },
    });
    try {
      const result = await runCommand('php', [
        join(__dirname, 'consumer/enum_path_param.php'),
        dir,
        server.url,
      ]);
      expect(result.status, `stdout:\n${result.stdout}\nstderr:\n${result.stderr}`).toBe(0);
      expect(result.stdout).toContain('PHP_ENUM_PATH_OK');
      expect(server.requests.map((request) => request.url)).toEqual(['/tables/25']);
      expect(server.handlerErrors).toEqual([]);
    } finally {
      await server.close();
    }
  });
});

describe('generate-client php generator, a paginated operation under a path parameter', () => {
  let dir: string;

  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), 'php-page-path-'));
    writeGeneratedFiles(
      dir,
      await generateClient({
        api: await readDescription(join(__dirname, '../fixtures/paginated-path-param.yaml')),
        outputFileName: 'client.ts',
        generators: ['php'],
      })
    );
  });

  afterAll(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('the pagination methods pass PHPStan level 5', () => {
    const result = spawnSync(
      'phpstan',
      ['analyse', '--no-progress', '--level=5', '--memory-limit=1G', join(dir, 'client.php')],
      { encoding: 'utf-8' }
    );
    expect(result.status, `${result.stdout}\n${result.stderr}`).toBe(0);
  });

  it.each(['listOrderItemsPages', 'listOrderItemsItems'])(
    '%s substitutes the path parameter on every page',
    async (method) => {
      const result = await runCommand('php', [
        '-d',
        'display_errors=stderr',
        join(__dirname, 'consumer/paginate_path_param.php'),
        dir,
        method,
      ]);
      expect(result.status, result.stderr).toBe(0);
      expect(JSON.parse(result.stdout)).toEqual([
        ['https://api.example.com/orders/ord%2F7/items', null],
        ['https://api.example.com/orders/ord%2F7/items', 'c2'],
      ]);
    }
  );
});

describe('generate-client php generator, parameters named like the variables of a method', () => {
  const spec = join(__dirname, '../fixtures/local-name-params.yaml');
  let dir: string;

  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), 'php-local-names-'));
    writeGeneratedFiles(
      dir,
      await generateClient({
        api: await readDescription(spec),
        outputFileName: 'client.ts',
        generators: ['php'],
      })
    );
  });

  afterAll(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('sends the values the caller passed', async () => {
    const server = await MockServer.start(spec, {
      handlers: {
        getThing: () => ({ status: 200, body: { this: 'x' } }),
        listItems: ({ request }) => ({
          status: 200,
          body: { items: [{}], next: request.query.cursor === undefined ? 'c2' : undefined },
        }),
      },
    });
    try {
      const result = await runCommand('php', [
        join(__dirname, 'consumer/local_name_params.php'),
        dir,
        server.url,
      ]);
      expect(result.status, `stdout:\n${result.stdout}\nstderr:\n${result.stderr}`).toBe(0);
      expect(result.stdout).toContain('PHP_LOCAL_NAMES_OK');
      expect(server.requests.map((request) => request.url)).toEqual([
        '/things/t%2F1?query=q1&this=t1',
        '/items?base=b1',
        '/items?base=b1&cursor=c2',
      ]);
      expect(server.handlerErrors).toEqual([]);
    } finally {
      await server.close();
    }
  });

  it('passes PHPStan level 5', () => {
    const result = spawnSync(
      'phpstan',
      ['analyse', '--no-progress', '--level=5', '--memory-limit=1G', join(dir, 'client.php')],
      { encoding: 'utf-8' }
    );
    expect(result.status, `${result.stdout}\n${result.stderr}`).toBe(0);
  });
});

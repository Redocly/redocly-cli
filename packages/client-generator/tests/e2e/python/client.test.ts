import { generateClient } from '@redocly/client-generator';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { readDescription, runCommand, writeGeneratedFiles } from '../helpers/helpers.js';
import { MockServer } from '../helpers/mock-server.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const fixture = join(__dirname, '../fixtures/base.yaml');
const smokeScript = join(__dirname, 'consumer/smoke.py');
let workDir = '';
let generatedFile = '';

describe('generate-client python generator, base.yaml against the mock server', () => {
  beforeAll(async () => {
    workDir = mkdtempSync(join(tmpdir(), 'python-client-'));
    generatedFile = join(workDir, 'client.py');
    writeGeneratedFiles(
      workDir,
      await generateClient({
        api: await readDescription(fixture),
        outputFileName: 'client.ts',
        generators: ['python'],
      })
    );
  });

  afterAll(() => {
    rmSync(workDir, { recursive: true, force: true });
  });

  it('the generated client is valid Python', () => {
    const result = spawnSync('python3', ['-m', 'py_compile', generatedFile], {
      encoding: 'utf-8',
    });
    expect(result.status, result.stderr).toBe(0);
  });

  // The generated file lands in the user's own package, so it must pass their strictest
  // type checker too.
  it('the generated client passes mypy --strict', () => {
    const result = spawnSync(
      'python3',
      ['-m', 'mypy', '--strict', '--no-incremental', generatedFile],
      { encoding: 'utf-8' }
    );
    expect(result.status, result.stdout).toBe(0);
  });

  it('runs real HTTP against the mock server: hydration, bodies, ApiError', async () => {
    const server = await MockServer.start(fixture);
    try {
      const result = await runCommand('python3', [smokeScript, generatedFile, server.url]);
      expect(result.status, `stdout:\n${result.stdout}\nstderr:\n${result.stderr}`).toBe(0);
      expect(result.stdout).toContain('PYTHON_SMOKE_OK');
      expect(server.handlerErrors).toEqual([]);
    } finally {
      await server.close();
    }
  });
});

describe('generate-client python generator, models: pydantic', () => {
  // `models` is a per-generator option; the API takes it in `options`, as redocly.yaml does.
  let dir: string;
  let generated: string;

  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), 'python-pydantic-'));
    writeGeneratedFiles(
      dir,
      await generateClient({
        api: await readDescription(join(__dirname, '../fixtures/cafe.yaml')),
        outputFileName: 'client.ts',
        generators: ['python'],
        options: { python: { models: 'pydantic' } },
      })
    );
    generated = join(dir, 'client.py');
  });

  afterAll(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('emits BaseModel classes and names pydantic in the header', () => {
    const source = readFileSync(generated, 'utf-8');
    expect(source).toContain('pip install httpx pydantic');
    expect(source).toContain('from pydantic import BaseModel, ConfigDict, Field');
    expect(source).toContain('(BaseModel):');
    // The client and the runtime are the same in both model modes.
    expect(source).toContain('class Client:');
    expect(source).toContain('def decode(');
  });

  it('the generated client is valid Python', () => {
    const result = spawnSync('python3', ['-m', 'py_compile', generated], { encoding: 'utf-8' });
    expect(result.status, result.stderr).toBe(0);
  });

  it('decodes wire names through aliases, encodes them back, and resolves a nested discriminated union', () => {
    const result = spawnSync('python3', [join(__dirname, 'consumer/pydantic_models.py'), dir], {
      encoding: 'utf-8',
    });
    expect(result.status, `stdout:\n${result.stdout}\nstderr:\n${result.stderr}`).toBe(0);
    expect(result.stdout).toContain('PYDANTIC_MODELS_OK');
  });
});

describe('generate-client python generator, parameter names an SDK cannot take literally', () => {
  let dir: string;

  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), 'python-repeated-'));
    writeGeneratedFiles(
      dir,
      await generateClient({
        api: await readDescription(join(__dirname, '../fixtures/repeated-params.yaml')),
        outputFileName: 'client.ts',
        generators: ['python'],
        codeSamples: true,
      })
    );
  });

  afterAll(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('renames the repeat, keeps the wire name, and still parses', () => {
    const source = readFileSync(join(dir, 'client.py'), 'utf-8');
    // `id` in the path and in the query: the later one moves aside…
    expect(source).toContain('def get_thing(self, id: str, *, id_2: Optional[int] = None');
    // …and a parameter named after one of the method's own arguments does too.
    expect(source).toContain('def make_thing(self, body_2: str, ctx: str, body: Thing, *,');
    expect(source).toContain('timeout_2: Optional[str] = None');
    // The request is unchanged: the descriptor and the query keys keep the wire names.
    expect(source).toContain('_params["id"] = encode(id_2)');
    expect(source).toContain('_params["timeout"] = encode(timeout_2)');
    const result = spawnSync('python3', ['-m', 'py_compile', join(dir, 'client.py')], {
      encoding: 'utf-8',
    });
    expect(result.status, result.stderr).toBe(0);
  });

  it('calls the method by its own argument names in the docs snippet', () => {
    const samples = readFileSync(join(dir, 'client.code-samples.yaml'), 'utf-8');
    // The path parameter `body` is the argument `body_2`: a snippet that passed `body=`
    // twice would not even parse.
    expect(samples).toContain('client.make_thing(body_2="<body_2>", ctx="<ctx>", body=...)');
  });
});

describe('generate-client python generator, a paginated operation under a path parameter', () => {
  const spec = join(__dirname, '../fixtures/paginated-path-param.yaml');
  let dir: string;

  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), 'python-page-path-'));
    writeGeneratedFiles(
      dir,
      await generateClient({
        api: await readDescription(spec),
        outputFileName: 'client.ts',
        generators: ['python'],
      })
    );
  });

  afterAll(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('substitutes the path value into every page request', async () => {
    // What matters is the URL the iterator asks for: the path value must replace
    // `{orderId}` in the template on every page.
    const server = await MockServer.start(spec, {
      handlers: {
        listOrderItems: ({ request }) => ({
          status: 200,
          body: { items: [{ id: 'i1' }], next: request.query.cursor === undefined ? 'c2' : null },
        }),
      },
    });
    try {
      const result = await runCommand('python3', [
        join(__dirname, 'consumer/paginate_path_param.py'),
        dir,
        server.url,
      ]);
      expect(result.status, `stdout:\n${result.stdout}\nstderr:\n${result.stderr}`).toBe(0);
      expect(result.stdout).toContain('PYTHON_PAGE_PATH_OK');
      expect(server.requests.map((request) => request.url)).toEqual([
        '/orders/ord_7/items',
        '/orders/ord_7/items?cursor=c2',
      ]);
      expect(server.handlerErrors).toEqual([]);
    } finally {
      await server.close();
    }
  });
});

describe('generate-client python generator, parameters named like what a method uses', () => {
  const spec = join(__dirname, '../fixtures/local-name-params-python.yaml');
  let dir: string;

  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), 'python-local-names-'));
    writeGeneratedFiles(
      dir,
      await generateClient({
        api: await readDescription(spec),
        outputFileName: 'client.ts',
        generators: ['python'],
      })
    );
  });

  afterAll(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('sends the values the caller passed', async () => {
    const server = await MockServer.start(spec, {
      handlers: {
        getThing: () => ({ status: 200, body: { name: 'x' } }),
        listStoreItems: ({ request }) => ({
          status: 200,
          body: { items: [{}], next: request.query.cursor === undefined ? 'c2' : undefined },
        }),
      },
    });
    try {
      const result = await runCommand('python3', [
        join(__dirname, 'consumer/local_name_params.py'),
        dir,
        server.url,
      ]);
      expect(result.status, `stdout:\n${result.stdout}\nstderr:\n${result.stderr}`).toBe(0);
      expect(result.stdout).toContain('PYTHON_LOCAL_NAMES_OK');
      expect(server.requests.map((request) => request.url)).toEqual([
        '/things/t1?params=p1&encode=e1&cast=c1&str=s1',
        '/stores/s1/items?base=b1&send=n1',
        '/stores/s1/items?base=b1&send=n1&cursor=c2',
      ]);
      expect(server.handlerErrors).toEqual([]);
    } finally {
      await server.close();
    }
  });

  it('passes mypy --strict', () => {
    const result = spawnSync(
      'python3',
      ['-m', 'mypy', '--strict', '--no-incremental', join(dir, 'client.py')],
      { encoding: 'utf-8' }
    );
    expect(result.status, `${result.stdout}\n${result.stderr}`).toBe(0);
  });
});

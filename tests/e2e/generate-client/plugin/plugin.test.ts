// The experimental custom-generator (plugin) API end-to-end: a `generators` entry that is a path
// specifier is dynamically imported and run alongside the built-ins, and a bad specifier fails fast.

import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { outdent } from 'outdent';

import { runCommandResult } from '../../helpers.js';
import { cliEntry, repoRoot } from '../helpers.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const cafe = join(repoRoot, 'resources/cafe.yaml');
const plugin = join(__dirname, 'route-map-plugin.mjs');

describe('generate-client custom generator (plugin) API', () => {
  let dir = '';
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'generate-client-plugin-'));
  });
  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('loads a generator from a path specifier and runs it alongside the sdk', () => {
    const output = join(dir, 'client.ts');
    const result = runCommandResult(
      'node',
      [
        cliEntry,
        'generate-client',
        cafe,
        '--output',
        output,
        '--generator',
        'typescript',
        '--generator',
        plugin,
      ],
      { testPath: __dirname }
    );

    expect(result.status, `${result.stdout}\n${result.stderr}`).toBe(0);
    expect(existsSync(output)).toBe(true);
    const routesFile = join(dir, 'client.routes.ts');
    expect(existsSync(routesFile)).toBe(true);
    const routes = readFileSync(routesFile, 'utf-8');
    expect(routes).toContain('export const routes = {');
    // The plugin walked the same IR the built-ins see (real operations from cafe.yaml).
    expect(routes).toMatch(/: '(GET|POST|PUT|PATCH|DELETE) \//);
  });

  it('resolves a relative --generator path against the cwd, not the --config dir', () => {
    cpSync(plugin, join(dir, 'route-map-plugin.mjs'));
    const result = runCommandResult(
      'node',
      [
        cliEntry,
        'generate-client',
        cafe,
        '--output',
        join(dir, 'client.ts'),
        '--generator',
        'typescript',
        '--generator',
        './route-map-plugin.mjs',
        '--config',
        // A config folder without the plugin: resolving against it would fail.
        join(__dirname, 'config-elsewhere/redocly.yaml'),
      ],
      { testPath: dir }
    );
    expect(result.status, `${result.stdout}\n${result.stderr}`).toBe(0);
    expect(existsSync(join(dir, 'client.routes.ts'))).toBe(true);
  });

  it('loads a generator from a relative path without a leading ./', () => {
    mkdirSync(join(dir, 'tools'));
    cpSync(plugin, join(dir, 'tools/route-map-plugin.mjs'));
    const result = runCommandResult(
      'node',
      [
        cliEntry,
        'generate-client',
        cafe,
        '--output',
        'client.ts',
        '--generator',
        'typescript',
        '--generator',
        'tools/route-map-plugin.mjs',
      ],
      { testPath: dir }
    );
    expect(result.status, `${result.stdout}\n${result.stderr}`).toBe(0);
    expect(existsSync(join(dir, 'client.routes.ts'))).toBe(true);
  });

  it("validates the generator's declared options from the config block and passes them to run", () => {
    cpSync(plugin, join(dir, 'route-map-plugin.mjs'));
    const config = join(dir, 'redocly.yaml');

    writeFileSync(
      config,
      outdent`
        extends: []
        client:
          generators: [typescript, ./route-map-plugin.mjs]
          options:
            route-map:
              exportName: paths
      `,
      'utf-8'
    );
    const valid = runCommandResult(
      'node',
      [cliEntry, 'generate-client', cafe, '--output', join(dir, 'client.ts'), '--config', config],
      { testPath: dir }
    );
    expect(valid.status, `${valid.stdout}\n${valid.stderr}`).toBe(0);
    expect(readFileSync(join(dir, 'client.routes.ts'), 'utf-8')).toContain(
      'export const paths = {'
    );

    writeFileSync(
      config,
      outdent`
        extends: []
        client:
          generators: [typescript, ./route-map-plugin.mjs]
          options:
            route-map:
              exportname: paths
      `,
      'utf-8'
    );
    const typo = runCommandResult(
      'node',
      [cliEntry, 'generate-client', cafe, '--output', join(dir, 'client.ts'), '--config', config],
      { testPath: dir }
    );
    expect(typo.status).not.toBe(0);
    expect(`${typo.stdout}\n${typo.stderr}`).toMatch(/unknown option "exportname".*exportName/s);
  });

  it('loads a generator package from the node_modules of the project', () => {
    const packageDir = join(dir, 'node_modules/route-map-generator');
    mkdirSync(packageDir, { recursive: true });
    cpSync(plugin, join(packageDir, 'index.mjs'));
    writeFileSync(
      join(packageDir, 'package.json'),
      JSON.stringify({ name: 'route-map-generator', exports: './index.mjs' }),
      'utf-8'
    );
    const result = runCommandResult(
      'node',
      [
        cliEntry,
        'generate-client',
        cafe,
        '--output',
        'client.ts',
        '--generator',
        'typescript',
        '--generator',
        'route-map-generator',
      ],
      { testPath: dir }
    );

    expect(result.status, `${result.stdout}\n${result.stderr}`).toBe(0);
    expect(existsSync(join(dir, 'client.routes.ts'))).toBe(true);
  });

  it('writes no file of a generator outside the output folder', () => {
    writeFileSync(
      join(dir, 'outside-generator.mjs'),
      outdent`
        export default {
          name: 'outside',
          run: () => [{ path: '../outside.ts', content: 'export {};' }],
        };
      `,
      'utf-8'
    );
    const result = runCommandResult(
      'node',
      [
        cliEntry,
        'generate-client',
        cafe,
        '--output',
        'out/client.ts',
        '--generator',
        './outside-generator.mjs',
      ],
      { testPath: dir }
    );

    expect(result.status).toBe(1);
    expect(result.stderr).toContain(
      'Refusing to write "../outside.ts" outside the output directory'
    );
    expect(existsSync(join(dir, 'outside.ts'))).toBe(false);
  });

  it('resolves a local directory package via its entry point and rejects an empty directory', () => {
    const genDir = join(dir, 'route-map-dir');
    mkdirSync(genDir, { recursive: true });
    cpSync(plugin, join(genDir, 'index.mjs'));
    writeFileSync(
      join(genDir, 'package.json'),
      JSON.stringify({ type: 'module', main: './index.mjs' }),
      'utf-8'
    );
    mkdirSync(join(dir, 'empty-dir'), { recursive: true });

    const ok = runCommandResult(
      'node',
      [
        cliEntry,
        'generate-client',
        cafe,
        '--output',
        'client.ts',
        '--generator',
        'typescript',
        '--generator',
        './route-map-dir',
      ],
      { testPath: dir }
    );
    expect(ok.status, `${ok.stdout}\n${ok.stderr}`).toBe(0);
    expect(existsSync(join(dir, 'client.routes.ts'))).toBe(true);

    const empty = runCommandResult(
      'node',
      [cliEntry, 'generate-client', cafe, '--output', 'client.ts', '--generator', './empty-dir'],
      { testPath: dir }
    );
    expect(empty.status).toBe(1);
    expect(empty.stderr).toContain('not found');
  });

  it('refuses a generator that emits the output directory itself', () => {
    writeFileSync(
      join(dir, 'dot-generator.mjs'),
      outdent`
        export default {
          name: 'dot',
          run: () => [{ path: '.', content: 'export {};' }],
        };
      `,
      'utf-8'
    );
    const result = runCommandResult(
      'node',
      [
        cliEntry,
        'generate-client',
        cafe,
        '--output',
        'out/client.ts',
        '--generator',
        './dot-generator.mjs',
      ],
      { testPath: dir }
    );

    expect(result.status).toBe(1);
    expect(result.stderr).toContain('Refusing to write "."');
  });

  it('fails before it generates when a generator is not found', () => {
    const result = runCommandResult(
      'node',
      [
        cliEntry,
        'generate-client',
        cafe,
        '--output',
        join(dir, 'client.ts'),
        '--generator',
        'typescript',
        '--generator',
        join(dir, 'missing-plugin.mjs'),
      ],
      { testPath: __dirname }
    );
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('missing-plugin.mjs" not found');
    expect(result.stderr).not.toContain('Generating client');
  });

  it.each([
    // A `data:` URL would run code straight from the configuration.
    { generator: 'data:text/javascript,export default {}', message: 'not found' },
    { generator: 'DATA:text/javascript,export default {}', message: 'not found' },
    { generator: 'https://example.com/generator.mjs', message: 'not found' },
    { generator: './no-generator.mjs', message: 'must export a generator' },
    { generator: './null-generator.mjs', message: 'must export a generator' },
    { generator: 'sdk', message: 'The "sdk" generator is now named "typescript"' },
  ])('rejects the generator entry $generator', ({ generator, message }) => {
    writeFileSync(join(dir, 'no-generator.mjs'), 'export const unrelated = 42;\n', 'utf-8');
    writeFileSync(join(dir, 'null-generator.mjs'), 'export const generator = null;\n', 'utf-8');
    const result = runCommandResult(
      'node',
      [cliEntry, 'generate-client', cafe, '--output', 'client.ts', '--generator', generator],
      { testPath: dir }
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(message);
    expect(existsSync(join(dir, 'client.ts'))).toBe(false);
  });
});

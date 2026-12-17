// `redocly generate-client` with a flag must write the same files as `generateClient` with the
// matching option. If the CLI drops or renames a flag, the two outputs differ. The tests in
// packages/client-generator/tests/e2e call `generateClient` directly, so this file proves the CLI layer.
import { generateClient, type GenerateClientOptions } from '@redocly/client-generator';
import { makeDocumentFromString } from '@redocly/openapi-core';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { runCommandResult } from '../helpers.js';
import { cliEntry, repoRoot } from './helpers.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const fixture = join(repoRoot, 'resources/cafe.yaml');

// Each case uses a value that is not the default, so a lost flag changes the output.
const cases: Array<{ flags: string[]; options: Partial<GenerateClientOptions> }> = [
  {
    flags: ['--server-url', 'https://flags.example.com'],
    options: { serverUrl: 'https://flags.example.com' },
  },
  { flags: ['--output-mode', 'split'], options: { outputMode: 'split' } },
  { flags: ['--runtime', 'module'], options: { runtime: 'module' } },
  {
    flags: ['--output-mode', 'split', '--import-ext', 'ts'],
    options: { outputMode: 'split', importExt: 'ts' },
  },
  { flags: ['--args-style', 'flat'], options: { argsStyle: 'flat' } },
  // The CLI resolves a relative path against the cwd, which is this folder.
  {
    flags: ['--setup', 'client-setup/setup.ts'],
    options: { setupSource: readFileSync(join(__dirname, 'client-setup/setup.ts'), 'utf-8') },
  },
  { flags: ['--error-mode', 'result'], options: { errorMode: 'result' } },
  {
    flags: ['--generator', 'go', '--go-package', 'cafe'],
    options: { generators: ['go'], goPackage: 'cafe' },
  },
  {
    flags: ['--generator', 'typescript', '--generator', 'transformers', '--date-type', 'Date'],
    options: { generators: ['typescript', 'transformers'], dateType: 'Date' },
  },
  {
    flags: [
      '--generator',
      'typescript',
      '--generator',
      'mock',
      '--mock-data',
      'faker',
      '--mock-seed',
      '42',
    ],
    options: { generators: ['typescript', 'mock'], mockData: 'faker', mockSeed: 42 },
  },
  {
    flags: ['--generator', 'typescript', '--generator', 'cli', '--docs'],
    options: { generators: ['typescript', 'cli'], docs: true },
  },
];

/** Read every file in `dir`, keyed by its path relative to `dir`, with forward slashes. */
function readFiles(dir: string): Record<string, string> {
  const files: Record<string, string> = {};
  for (const name of readdirSync(dir, { recursive: true, encoding: 'utf-8' })) {
    const path = join(dir, name);
    if (statSync(path).isFile()) {
      files[name.split(sep).join('/')] = readFileSync(path, 'utf-8');
    }
  }
  return files;
}

describe('generate-client CLI flags', () => {
  it.each(cases)(
    '$flags writes the same files as the matching option',
    async ({ flags, options }) => {
      const cliDir = mkdtempSync(join(tmpdir(), 'cli-flags-cli-'));
      try {
        const result = runCommandResult(
          'node',
          [cliEntry, 'generate-client', fixture, '--output', join(cliDir, 'client.ts'), ...flags],
          { testPath: __dirname }
        );
        expect(result.status, result.stderr).toBe(0);
        const { files } = await generateClient({
          api: makeDocumentFromString(readFileSync(fixture, 'utf-8'), fixture),
          outputFileName: 'client.ts',
          ...options,
        });
        expect(readFiles(cliDir)).toEqual(
          Object.fromEntries(files.map(({ path, content }) => [path, content]))
        );
      } finally {
        rmSync(cliDir, { recursive: true, force: true });
      }
    }
  );

  it('explains the .ts output path to a run that names the file of another language', () => {
    const result = runCommandResult(
      'node',
      [cliEntry, 'generate-client', fixture, '--generator', 'go', '--output', 'client.go'],
      { testPath: __dirname }
    );
    expect(result.stderr.replaceAll(__dirname, '<cwd>')).toMatchInlineSnapshot(`
      "
      ❌  output must be a path that ends in .ts.
         The python, go, php, and java generators write a file with their own extension beside it.
         Got: <cwd>/client.go


      "
    `);
    expect(result.status).toBe(1);
  });
});

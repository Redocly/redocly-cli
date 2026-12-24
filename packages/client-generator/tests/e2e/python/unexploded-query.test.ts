import { generateClient } from '@redocly/client-generator';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
let dir = '';

describe('generate-client python generator, an array query parameter with explode: false', () => {
  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), 'python-unexploded-'));
    await generateClient({
      api: join(__dirname, '../fixtures/unexploded-query.yaml'),
      output: join(dir, 'client.ts'),
      generators: ['python'],
    });
  });

  afterAll(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('sends the items as one value with a literal comma, from the method and its pagination wrappers', () => {
    const result = spawnSync('python3', [join(__dirname, 'consumer/unexploded_query.py'), dir], {
      encoding: 'utf-8',
    });
    expect(result.status, `stdout:\n${result.stdout}\nstderr:\n${result.stderr}`).toBe(0);
    expect(result.stdout).toContain('UNEXPLODED_QUERY_OK');
  });
});

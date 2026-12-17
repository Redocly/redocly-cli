import { generateClient } from '@redocly/client-generator';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));

describe.each(['dataclass', 'pydantic'])(
  'generate-client python generator, null in request bodies (models: %s)',
  (models) => {
    let dir: string;

    beforeAll(async () => {
      dir = mkdtempSync(join(tmpdir(), 'python-explicit-null-'));
      await generateClient({
        api: join(__dirname, '../fixtures/explicit-null.yaml'),
        output: join(dir, 'client.ts'),
        generators: ['python'],
        options: { python: { models } },
      });
    });

    afterAll(() => {
      rmSync(dir, { recursive: true, force: true });
    });

    it('the generated client passes mypy --strict', () => {
      const result = spawnSync(
        'python3',
        ['-m', 'mypy', '--strict', '--no-incremental', join(dir, 'client.py')],
        { encoding: 'utf-8' }
      );
      expect(result.status, result.stdout).toBe(0);
    });

    it('sends null only where the description allows it, and leaves UNSET fields out', () => {
      const result = spawnSync('python3', [join(__dirname, 'consumer/explicit_null.py'), dir], {
        encoding: 'utf-8',
      });
      expect(result.status, `stdout:\n${result.stdout}\nstderr:\n${result.stderr}`).toBe(0);
      expect(result.stdout).toContain('EXPLICIT_NULL_OK');
    });
  }
);

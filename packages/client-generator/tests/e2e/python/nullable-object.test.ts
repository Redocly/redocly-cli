import { generateClient } from '@redocly/client-generator';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));

describe.each(['dataclass', 'pydantic'])(
  'generate-client python generator, a nullable object schema (models: %s)',
  (models) => {
    let dir: string;

    beforeAll(async () => {
      dir = mkdtempSync(join(tmpdir(), 'python-nullable-object-'));
      await generateClient({
        api: join(__dirname, '../fixtures/nullable-object.yaml'),
        output: join(dir, 'client.ts'),
        generators: ['python'],
        options: { python: { models } },
      });
    });

    afterAll(() => {
      rmSync(dir, { recursive: true, force: true });
    });

    it('generates the class, and every reference to it is Optional', () => {
      const source = readFileSync(join(dir, 'client.py'), 'utf-8');
      expect(source).toContain('class Delivery');
      expect(source).toContain('delivery: Optional[Delivery]');
      expect(source).toContain('past_deliveries: Optional[List[Optional[Delivery]]] = ');
      const result = spawnSync(
        'python3',
        ['-m', 'mypy', '--strict', '--no-incremental', join(dir, 'client.py')],
        { encoding: 'utf-8' }
      );
      expect(result.status, result.stdout).toBe(0);
    });

    it('decodes the object into its class and null into None, in a field and in an array', () => {
      const result = spawnSync('python3', [join(__dirname, 'consumer/nullable_object.py'), dir], {
        encoding: 'utf-8',
      });
      expect(result.status, `stdout:\n${result.stdout}\nstderr:\n${result.stderr}`).toBe(0);
      expect(result.stdout).toContain('NULLABLE_OBJECT_OK');
    });
  }
);

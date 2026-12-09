import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { runCommandResult } from '../../helpers.js';
import { cliEntry, repoRoot } from '../helpers.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

describe('generate-client generated output', () => {
  it.each([
    ['typescript', 'client.ts'],
    ['go', 'client.go'],
    ['php', 'client.php'],
    ['java', 'Client.java'],
    ['python', 'client.py'],
  ])('the %s client matches the snapshot', async (generator, fileName) => {
    const outputDir = mkdtempSync(join(tmpdir(), `generate-client-${generator}-`));

    try {
      const result = runCommandResult(
        'node',
        [
          cliEntry,
          'generate-client',
          join(repoRoot, 'resources/cafe.yaml'),
          '--generator',
          generator,
          '--output',
          join(outputDir, 'client.ts'),
        ],
        { testPath: __dirname }
      );

      expect(result.status, result.stderr).toBe(0);

      await expect(readFileSync(join(outputDir, fileName), 'utf-8')).toMatchFileSnapshot(
        join(__dirname, '__snapshots__', `${generator}.txt`)
      );
    } finally {
      rmSync(outputDir, { recursive: true, force: true });
    }
  });
});

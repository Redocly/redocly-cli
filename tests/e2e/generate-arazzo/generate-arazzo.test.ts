import { readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { cleanupOutput, getCommandOutput, getParams } from '../helpers.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const indexEntryPoint = join(process.cwd(), 'packages/cli/lib/index.js');

describe('generate-arazzo', () => {
  const folderPath = __dirname;

  test('reports a missing description file without a stack trace', async () => {
    const testPath = join(folderPath, 'missing-description');
    const args = getParams(indexEntryPoint, ['generate-arazzo', 'missing.yaml']);
    const result = getCommandOutput(args, { testPath });
    await expect(cleanupOutput(result)).toMatchFileSnapshot(join(testPath, 'snapshot.txt'));
  });

  test('escapes every slash of a path in the operationPath', async () => {
    const testPath = join(folderPath, 'path-with-several-segments');
    const outputFile = join(testPath, 'auto-generated.arazzo.yaml');
    try {
      getCommandOutput(getParams(indexEntryPoint, ['generate-arazzo', 'cafe.yaml']), { testPath });
      await expect(readFileSync(outputFile, 'utf8')).toMatchFileSnapshot(
        join(testPath, 'snapshot.arazzo.yaml')
      );
    } finally {
      rmSync(outputFile, { force: true });
    }
  });
});

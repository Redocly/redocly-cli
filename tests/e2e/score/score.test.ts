import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { getCommandOutput, getParams, cleanupOutput } from '../helpers.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const indexEntryPoint = join(process.cwd(), 'packages/cli/lib/index.js');

describe('score', () => {
  const folderPath = __dirname;

  test('score should produce correct stylish output', async () => {
    const testPath = join(folderPath, 'score-stylish');
    const args = getParams(indexEntryPoint, ['score', 'museum.yaml']);
    const result = getCommandOutput(args, { testPath });
    await expect(cleanupOutput(result)).toMatchFileSnapshot(join(testPath, 'snapshot.txt'));
  });

  test('score should produce correct JSON output', async () => {
    const testPath = join(folderPath, 'score-json');
    const args = getParams(indexEntryPoint, ['score', 'museum.yaml', '--format=json']);
    const result = getCommandOutput(args, { testPath });
    await expect(cleanupOutput(result)).toMatchFileSnapshot(join(testPath, 'snapshot.txt'));
  });

  test('score should produce correct output for minimal API', async () => {
    const testPath = join(folderPath, 'score-minimal');
    const args = getParams(indexEntryPoint, ['score', 'openapi.yaml']);
    const result = getCommandOutput(args, { testPath });
    await expect(cleanupOutput(result)).toMatchFileSnapshot(join(testPath, 'snapshot.txt'));
  });

  test('score should rank recommendations in stylish output', async () => {
    const testPath = join(folderPath, 'score-recommendations-stylish');
    const args = getParams(indexEntryPoint, ['score', 'cafe.yaml']);
    const result = getCommandOutput(args, { testPath });
    await expect(cleanupOutput(result)).toMatchFileSnapshot(join(testPath, 'snapshot.txt'));
  });

  test('score should report invalid YAML without a stack trace', async () => {
    const testPath = join(folderPath, 'score-invalid-yaml');
    const args = getParams(indexEntryPoint, ['score', 'openapi.yaml']);
    const result = getCommandOutput(args, { testPath });
    await expect(cleanupOutput(result)).toMatchFileSnapshot(join(testPath, 'snapshot.txt'));
  });

  test('score should name each $ref that does not resolve', async () => {
    const testPath = join(folderPath, 'score-unresolved-ref');
    const args = getParams(indexEntryPoint, ['score', 'openapi.yaml']);
    const result = getCommandOutput(args, { testPath });
    await expect(cleanupOutput(result)).toMatchFileSnapshot(join(testPath, 'snapshot.txt'));
  });

  test('score should apply the decorators of the API', async () => {
    const testPath = join(folderPath, 'score-api-decorators');
    const args = getParams(indexEntryPoint, ['score', 'cafe']);
    const result = getCommandOutput(args, { testPath });
    await expect(cleanupOutput(result)).toMatchFileSnapshot(join(testPath, 'snapshot.txt'));
  });

  test('score should print a JSON line for each API with ndjson output', async () => {
    const testPath = join(folderPath, 'score-ndjson');
    const args = getParams(indexEntryPoint, [
      'score',
      'second.yaml',
      'missing.yaml',
      '../score-{invalid-yaml,minimal}/*.yaml',
      'empty.yaml',
      'not-an-api.yaml',
      'swagger.yaml',
      '../score-unresolved-ref/openapi.yaml',
      'remote-ref.yaml',
      'invalid-structure.yaml',
      '--format=ndjson',
    ]);
    const result = getCommandOutput(args, { testPath });
    const output = cleanupOutput(result).replace(/"totalTimeMs":\d+/g, '"totalTimeMs":"<ms>"');
    await expect(output).toMatchFileSnapshot(join(testPath, 'snapshot.txt'));
  });

  test('score should add recommendations to JSON output', async () => {
    const testPath = join(folderPath, 'score-recommendations-json');
    const args = getParams(indexEntryPoint, ['score', 'cafe.yaml', '--format=json']);
    const result = getCommandOutput(args, { testPath });
    await expect(cleanupOutput(result)).toMatchFileSnapshot(join(testPath, 'snapshot.txt'));
  });
});

import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { getCommandOutput, getParams, cleanupOutput } from '../helpers.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const indexEntryPoint = join(process.cwd(), 'packages/cli/lib/index.js');

describe('lint', () => {
  test('lint valid Arazzo description', async () => {
    const dirName = 'arazzo-valid-test-description';
    const testPath = join(__dirname, `${dirName}`);

    const args = getParams(indexEntryPoint, ['lint', 'museum.yaml']);

    const result = getCommandOutput(args, { testPath });
    await expect(cleanupOutput(result)).toMatchFileSnapshot(join(testPath, 'snapshot.txt'));
  });

  test('lint valid Arazzo 1.1 description', async () => {
    const dirName = 'arazzo-1-1-valid-description';
    const testPath = join(__dirname, `${dirName}`);

    const args = getParams(indexEntryPoint, ['lint', 'cafe-workflows.yaml']);

    const result = getCommandOutput(args, { testPath });
    await expect(cleanupOutput(result)).toMatchFileSnapshot(join(testPath, 'snapshot.txt'));
  });

  test('lint not valid Arazzo description', async () => {
    const dirName = 'arazzo-not-valid-test-description';
    const testPath = join(__dirname, `${dirName}`);

    const args = getParams(indexEntryPoint, ['lint', 'museum.yaml']);

    const result = getCommandOutput(args, { testPath });
    await expect(cleanupOutput(result)).toMatchFileSnapshot(join(testPath, 'snapshot.txt'));
  });

  test('lint Arazzo description with a malformed sourceDescriptions list', async () => {
    const dirName = 'arazzo-malformed-source-descriptions';
    const testPath = join(__dirname, `${dirName}`);

    const args = getParams(indexEntryPoint, ['lint', 'cafe-workflows.yaml']);

    const result = getCommandOutput(args, { testPath });
    await expect(cleanupOutput(result)).toMatchFileSnapshot(join(testPath, 'snapshot.txt'));
  });

  test('arazzo-type-extensions-with-plugin', async () => {
    const dirName = 'arazzo-type-extensions-with-plugin';
    const testPath = join(__dirname, `${dirName}`);

    const args = getParams(indexEntryPoint, ['lint', 'museum.yaml', '--config=redocly.yaml']);

    const result = getCommandOutput(args, { testPath });
    await expect(cleanupOutput(result)).toMatchFileSnapshot(join(testPath, 'snapshot.txt'));
  });

  test('skip-rules', async () => {
    const dirName = 'skip-rules';
    const testPath = join(__dirname, `${dirName}`);

    const args = getParams(indexEntryPoint, [
      'lint',
      '--skip-rule=operation-4xx-response',
      '--skip-rule',
      'rule/operationId-casing',
    ]);

    const result = getCommandOutput(args, { testPath });
    await expect(cleanupOutput(result)).toMatchFileSnapshot(join(testPath, 'snapshot_2.txt'));
  });

  test('lint file with constructor property in schema', async () => {
    const testPath = join(__dirname, '../fixtures/constructor-property');
    const args = getParams(indexEntryPoint, ['lint', 'openapi.yaml']);

    const result = getCommandOutput(args, { testPath });
    await expect(cleanupOutput(result)).toMatchFileSnapshot(join(testPath, 'snapshot.txt'));
  });

  test('lint file by alias using file path (at the config level)', async () => {
    const dirName = 'assertions-severity-override';
    const testPath = join(__dirname, `${dirName}`);

    const args = getParams(indexEntryPoint, ['lint', 'openapi.yaml']);

    const result = getCommandOutput(args, { testPath });
    await expect(cleanupOutput(result)).toMatchFileSnapshot(join(testPath, 'snapshot.txt'));
  });

  test('lint file by alias using file path (not from the config level)', async () => {
    const dirName = 'assertions-severity-override';
    const testPath = join(__dirname, `${dirName}`);

    const args = getParams(indexEntryPoint, [
      'lint',
      join(testPath, 'openapi.yaml'),
      '--config',
      join(testPath, 'redocly.yaml'),
    ]);

    const result = getCommandOutput(args, {});
    await expect(cleanupOutput(result)).toMatchFileSnapshot(join(testPath, 'snapshot_2.txt'));
  });

  test('lint file by alias using file path (without using extends in config) (at the config level)', async () => {
    const dirName = 'assertions-severity-override-without-extends';
    const testPath = join(__dirname, `${dirName}`);

    const args = getParams(indexEntryPoint, ['lint', 'openapi.yaml']);

    const result = getCommandOutput(args, { testPath });
    await expect(cleanupOutput(result)).toMatchFileSnapshot(join(testPath, 'snapshot.txt'));
  });

  test('lint file by alias using file path (without using extends in config) (not from the config level)', async () => {
    const dirName = 'assertions-severity-override-without-extends';
    const testPath = join(__dirname, `${dirName}`);

    const args = getParams(indexEntryPoint, [
      'lint',
      join(testPath, 'openapi.yaml'),
      '--config',
      join(testPath, 'redocly.yaml'),
    ]);

    const result = getCommandOutput(args, {});
    await expect(cleanupOutput(result)).toMatchFileSnapshot(join(testPath, 'snapshot_2.txt'));
  });

  test('lint a description with $refs in schemas that have an $id', async () => {
    const dirName = 'schema-id-refs';
    const testPath = join(__dirname, `${dirName}`);

    const args = getParams(indexEntryPoint, ['lint', 'openapi.yaml']);

    const result = getCommandOutput(args, { testPath });
    await expect(cleanupOutput(result)).toMatchFileSnapshot(join(testPath, 'snapshot.txt'));
  });

  test('lint a description with $refs from outside to schemas that have an $id', async () => {
    const dirName = 'schema-id-refs-from-outside';
    const testPath = join(__dirname, `${dirName}`);

    const args = getParams(indexEntryPoint, ['lint', 'openapi.yaml']);

    const result = getCommandOutput(args, { testPath });
    await expect(cleanupOutput(result)).toMatchFileSnapshot(join(testPath, 'snapshot.txt'));
  });
});

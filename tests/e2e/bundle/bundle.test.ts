import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import {
  getCommandOutput,
  getEntrypoints,
  getParams,
  cleanupOutput,
  runCommandResult,
} from '../helpers.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const indexEntryPoint = join(process.cwd(), 'packages/cli/lib/index.js');

describe('bundle', () => {
  const excludeFolders = [
    'bundle-remove-unused-components',
    'bundle-remove-unused-components-from-config',
    'bundle-remove-unused-components-from-api-config',
    'bundle-arazzo-valid-test-description',
    'bundle-no-output-without-inline-apis',
    'bundle-output-option-with-alias',
    'bundle-repeated-output',
    'bundle-use-titles-for-component-names-collision',
    'bundle-overlays',
    'bundle-metafile',
  ];
  const folderPath = __dirname;
  const contents = readdirSync(folderPath).filter((folder) => !excludeFolders.includes(folder));

  for (const file of contents) {
    const testPath = join(folderPath, file);
    if (statSync(testPath).isFile()) {
      continue;
    }

    const entryPoints = getEntrypoints(testPath);

    const args = getParams(indexEntryPoint, ['bundle', ...entryPoints]);

    test(file, async () => {
      const result = getCommandOutput(args, { testPath });
      await expect(cleanupOutput(result)).toMatchFileSnapshot(join(testPath, 'snapshot.txt'));
    });
  }

  test('bundle-arazzo-valid-test-description', async () => {
    const testPath = join(folderPath, 'bundle-arazzo-valid-test-description');
    const args = getParams(indexEntryPoint, ['bundle', 'museum.yaml']);

    const result = getCommandOutput(args, { testPath });
    await expect(cleanupOutput(result)).toMatchFileSnapshot(join(testPath, 'snapshot.txt'));
  });

  test('bundle should NOT be invoked IF no positional apis provided AND --output specified', async () => {
    const testPath = join(folderPath, 'bundle-no-output-without-inline-apis');
    const args = getParams(indexEntryPoint, ['bundle', '--output=dist']);
    const result = getCommandOutput(args, { testPath });
    await expect(cleanupOutput(result)).toMatchFileSnapshot(join(testPath, 'snapshot.txt'));
  });

  test('bundle writes to --output for an alias with output in the config', async () => {
    const testPath = join(folderPath, 'bundle-output-option-with-alias');
    const args = getParams(indexEntryPoint, ['bundle', 'menu', '--output=output/option.yaml']);
    const result = getCommandOutput(args, { testPath });
    await expect(cleanupOutput(result)).toMatchFileSnapshot(join(testPath, 'snapshot.txt'));
  });

  test('bundle writes the file dependencies of one API to the metafile', async () => {
    const testPath = join(folderPath, 'bundle-metafile');
    const outputDir = mkdtempSync(join(tmpdir(), 'metafile-'));
    try {
      const metafilePath = join(outputDir, 'meta.json');
      const args = getParams(indexEntryPoint, ['bundle', 'menu', `--metafile=${metafilePath}`]);
      getCommandOutput(args, { testPath });
      const metafile = JSON.parse(readFileSync(metafilePath, 'utf-8'));
      expect(metafile.fileDependencies).toEqual(['menu.yaml', 'schemas/MenuItem.yaml']);
    } finally {
      rmSync(outputDir, { recursive: true, force: true });
    }
  });

  test('bundle writes no metafile for several APIs', async () => {
    const testPath = join(folderPath, 'bundle-metafile');
    const outputDir = mkdtempSync(join(tmpdir(), 'metafile-'));
    try {
      const metafilePath = join(outputDir, 'meta.json');
      const args = getParams(indexEntryPoint, ['bundle', `--metafile=${metafilePath}`]);
      const result = getCommandOutput(args, { testPath });
      await expect(cleanupOutput(result)).toMatchFileSnapshot(join(testPath, 'snapshot.txt'));
      expect(existsSync(metafilePath)).toBe(false);
    } finally {
      rmSync(outputDir, { recursive: true, force: true });
    }
  });

  test('bundle with an overlay writes the non-UTF-8 file paths relative to the output file', async () => {
    const testPath = join(folderPath, 'bundle-external-value-non-utf8');
    const outputPath = join(testPath, 'output');
    try {
      const args = getParams(indexEntryPoint, [
        'bundle',
        'main',
        '--overlay=overlay.yaml',
        '--output=output/openapi.yaml',
      ]);
      getCommandOutput(args, { testPath });
      await expect(readFileSync(join(outputPath, 'openapi.yaml'), 'utf-8')).toMatchFileSnapshot(
        join(testPath, 'output-snapshot.txt')
      );
    } finally {
      rmSync(outputPath, { recursive: true, force: true });
    }
  });

  test('bundle to another folder lists only the files it read in the metafile', async () => {
    const testPath = join(folderPath, 'bundle-external-value-non-utf8');
    const outputPath = join(testPath, 'output');
    try {
      const args = getParams(indexEntryPoint, [
        'bundle',
        'main',
        '--remove-unused-components',
        '--metafile=output/meta.json',
        '--output=output/openapi.yaml',
      ]);
      getCommandOutput(args, { testPath });
      const metafile = JSON.parse(readFileSync(join(outputPath, 'meta.json'), 'utf-8'));
      expect(metafile.fileDependencies).toEqual([
        'openapi.yaml',
        'cappuccino.png',
        'examples/Brownie.yaml',
        'cappuccino.bmp',
        'cappuccino.txt',
        'brownie.png',
      ]);
    } finally {
      rmSync(outputPath, { recursive: true, force: true });
    }
  });

  test('bundle of a file URL writes the same non-UTF-8 file paths as of a path', async () => {
    const testPath = join(folderPath, 'bundle-external-value-non-utf8');
    const fileUrl = pathToFileURL(join(testPath, 'openapi.yaml')).href;
    const bundleToStdout = (api: string) =>
      runCommandResult('node', getParams(indexEntryPoint, ['bundle', api]), { testPath }).stdout;
    expect(bundleToStdout(fileUrl)).toBe(bundleToStdout('openapi.yaml'));
  });

  test('bundle warns when a written bundle replaces an earlier one', async () => {
    const testPath = join(folderPath, 'bundle-repeated-output');
    const args = getParams(indexEntryPoint, ['bundle']);
    const result = getCommandOutput(args, { testPath });
    await expect(cleanupOutput(result)).toMatchFileSnapshot(join(testPath, 'snapshot.txt'));
  });
});

describe('bundle with option: remove-unused-components', () => {
  test.each(['oas2', 'oas3'])('%s: should remove unused components', async (type) => {
    const testPath = join(__dirname, `bundle-remove-unused-components/${type}`);
    const entryPoints = getEntrypoints(testPath);
    const args = [indexEntryPoint, 'bundle', '--remove-unused-components', ...entryPoints];
    const result = getCommandOutput(args, { testPath });
    await expect(cleanupOutput(result)).toMatchFileSnapshot(
      join(testPath, 'remove-unused-components-snapshot.txt')
    );
  });
});

describe('bundle with option in config: remove-unused-components', () => {
  test.each(['oas2', 'oas3'])('%s: should remove unused components', async (type) => {
    const testPath = join(__dirname, `bundle-remove-unused-components-from-config/${type}`);
    const entryPoints = getEntrypoints(testPath);
    const args = [indexEntryPoint, 'bundle', ...entryPoints];
    const result = getCommandOutput(args, { testPath });
    await expect(cleanupOutput(result)).toMatchFileSnapshot(
      join(testPath, 'remove-unused-components-snapshot.txt')
    );
  });

  test.each([
    'oas3-parameter-ref-to-schema',
    'oas3-parameter-ref-to-schema-with-unused-schema-same-ref',
    'oas3-parameter-ref-to-schema-with-unused-schema-opposite-ref',
    'oas3-recursive-ref',
  ])('%s: should remove unused components', async (type) => {
    const testPath = join(__dirname, `bundle-remove-unused-components-from-config/${type}`);
    const args = getParams(indexEntryPoint, ['bundle', '--config=redocly.yaml']);
    const result = getCommandOutput(args, { testPath });
    await expect(cleanupOutput(result)).toMatchFileSnapshot(join(testPath, 'snapshot.txt'));
  });

  test.each(['oas2-without-option', 'oas3-without-option'])(
    "%s: shouldn't remove unused components",
    async (type) => {
      const testPath = join(__dirname, `bundle-remove-unused-components-from-config/${type}`);
      const entryPoints = getEntrypoints(testPath);
      const args = [indexEntryPoint, 'bundle', ...entryPoints];
      const result = getCommandOutput(args, { testPath });
      await expect(cleanupOutput(result)).toMatchFileSnapshot(
        join(testPath, 'without-remove-unused-components-snapshot.txt')
      );
    }
  );
});

describe('bundle with option in api config: remove-unused-components', () => {
  test('oas2: should remove unused components', async () => {
    const testPath = join(__dirname, 'bundle-remove-unused-components-from-api-config/oas2');
    const args = getParams(indexEntryPoint, ['bundle', '--config=redocly.yaml']);
    const result = getCommandOutput(args, { testPath });
    await expect(cleanupOutput(result)).toMatchFileSnapshot(
      join(testPath, 'remove-unused-components-snapshot.txt')
    );
  });

  test('oas3: should remove unused components', async () => {
    const testPath = join(__dirname, 'bundle-remove-unused-components-from-api-config/oas3');
    const args = getParams(indexEntryPoint, ['bundle', '--config=redocly.yaml']);
    const result = getCommandOutput(args, { testPath });
    await expect(cleanupOutput(result)).toMatchFileSnapshot(
      join(testPath, 'remove-unused-components-snapshot.txt')
    );
  });
});

describe('bundle without option in api config: do not remove unused components', () => {
  test('oas2-without-option: should not remove unused components', async () => {
    const testPath = join(
      __dirname,
      'bundle-remove-unused-components-from-api-config/oas2-without-option'
    );
    const args = getParams(indexEntryPoint, ['bundle', '--config=redocly.yaml']);
    const result = getCommandOutput(args, { testPath });
    await expect(cleanupOutput(result)).toMatchFileSnapshot(
      join(testPath, 'keep-unused-components-snapshot.txt')
    );
  });

  test('oas3-without-option: should not remove unused components', async () => {
    const testPath = join(
      __dirname,
      'bundle-remove-unused-components-from-api-config/oas3-without-option'
    );
    const args = getParams(indexEntryPoint, ['bundle', '--config=redocly.yaml']);
    const result = getCommandOutput(args, { testPath });
    await expect(cleanupOutput(result)).toMatchFileSnapshot(
      join(testPath, 'keep-unused-components-snapshot.txt')
    );
  });

  test('oas3-with-decorator-off: should not remove unused components in the first api, but remove in the second', async () => {
    const testPath = join(
      __dirname,
      'bundle-remove-unused-components-from-api-config/oas3-with-decorator-off'
    );
    const args = getParams(indexEntryPoint, ['bundle', '--config=redocly.yaml']);
    const result = getCommandOutput(args, { testPath });
    await expect(cleanupOutput(result)).toMatchFileSnapshot(
      join(testPath, 'keep-unused-components-snapshot.txt')
    );
  });

  test('oas3-turn-off-with-flag: should not remove unused components even if the arg passed', async () => {
    const testPath = join(
      __dirname,
      'bundle-remove-unused-components-from-api-config/oas3-turn-off-with-flag'
    );
    const args = getParams(indexEntryPoint, [
      'bundle',
      '--config=redocly.yaml',
      '--remove-unused-components',
    ]);
    const result = getCommandOutput(args, { testPath });
    await expect(cleanupOutput(result)).toMatchFileSnapshot(
      join(testPath, 'keep-unused-components-snapshot.txt')
    );
  });
});

describe('bundle with option: dereferenced', () => {
  it('description should not be from $ref', async () => {
    const testPath = join(__dirname, `bundle-description-dereferenced`);
    const args = getParams(indexEntryPoint, ['bundle', 'test.yaml', '--dereferenced']);

    const result = getCommandOutput(args, { testPath });
    await expect(cleanupOutput(result)).toMatchFileSnapshot(join(testPath, 'snapshot_2.txt'));
  });

  it('discriminator mapping should be replaced with correct references to components', async () => {
    const testPath = join(__dirname, `discriminator-mapping`);
    const args = getParams(indexEntryPoint, ['bundle', 'main.yaml', '--dereferenced']);

    const result = getCommandOutput(args, { testPath });
    await expect(cleanupOutput(result)).toMatchFileSnapshot(join(testPath, 'snapshot_2.txt'));
  });

  it('should compose sibling keywords of a root-level $ref', async () => {
    const testPath = join(__dirname, `sibling-refs-root-in-file`);
    const args = getParams(indexEntryPoint, ['bundle', 'openapi.yaml', '--dereferenced']);

    const result = getCommandOutput(args, { testPath });
    await expect(cleanupOutput(result)).toMatchFileSnapshot(join(testPath, 'snapshot_2.txt'));
  });
});

describe('bundle with long description', () => {
  it('description should not be in folded mode', async () => {
    const testPath = join(__dirname, `bundle-description-long`);
    const args = getParams(indexEntryPoint, ['bundle', 'test.yaml']);

    const result = getCommandOutput(args, { testPath });
    await expect(cleanupOutput(result)).toMatchFileSnapshot(join(testPath, 'snapshot_2.txt'));
  });
});

describe('bundle with option: component-names-strategy title', () => {
  test('fails when two schemas share a title-based name', async () => {
    const testPath = join(__dirname, 'bundle-use-titles-for-component-names-collision');
    const entryPoints = getEntrypoints(testPath);
    const args = [
      indexEntryPoint,
      'bundle',
      '--component-names-strategy',
      'title',
      '--component-renaming-conflicts-severity',
      'error',
      ...entryPoints,
    ];
    const result = getCommandOutput(args, { testPath });
    await expect(cleanupOutput(result)).toMatchFileSnapshot(join(testPath, 'snapshot.txt'));
  });

  test('bundles the same collision silently with --component-renaming-conflicts-severity off', async () => {
    const testPath = join(__dirname, 'bundle-use-titles-for-component-names-collision');
    const entryPoints = getEntrypoints(testPath);
    const args = [
      indexEntryPoint,
      'bundle',
      '--component-names-strategy',
      'title',
      '--component-renaming-conflicts-severity',
      'off',
      ...entryPoints,
    ];
    const result = getCommandOutput(args, { testPath });
    await expect(cleanupOutput(result)).toMatchFileSnapshot(join(testPath, 'snapshot-off.txt'));
  });
});

describe('bundle with overlays', () => {
  const testPath = join(__dirname, 'bundle-overlays');

  test('applies the overlays from the api config', async () => {
    const args = getParams(indexEntryPoint, ['bundle', '--config=redocly.yaml']);
    const result = getCommandOutput(args, { testPath });
    await expect(cleanupOutput(result)).toMatchFileSnapshot(join(testPath, 'snapshot-config.txt'));
  });

  test('applies the --overlay files instead of the overlays from the api config', async () => {
    const args = getParams(indexEntryPoint, [
      'bundle',
      '--config=redocly.yaml',
      '--overlay=overlays/branding.yaml',
    ]);
    const result = getCommandOutput(args, { testPath });
    await expect(cleanupOutput(result)).toMatchFileSnapshot(join(testPath, 'snapshot-flag.txt'));
  });

  test('reports an action that cannot be applied and does not create the bundle', async () => {
    const args = getParams(indexEntryPoint, [
      'bundle',
      'openapi.yaml',
      '--overlay=overlays/broken.yaml',
    ]);
    const result = getCommandOutput(args, { testPath });
    await expect(cleanupOutput(result)).toMatchFileSnapshot(join(testPath, 'snapshot-errors.txt'));
  });
});

// The project's root redocly.yaml only references config/redocly.yaml. That file writes some
// sections and apis inline, pulls others in with `$ref` from deeper folders and from the project
// root above it, and mixes a `$ref` with a sibling option, a `$ref` chain, a `$ref` on a path
// field itself two levels down, `../` paths that climb one to four levels back up, and a `$ref`
// over https into a config whose `root` is a URL. Every command below must find the files
// that these paths point to. A second root config, written by the test because its `$ref` is a
// `file://` URL of this machine, points at an api config of the project the same way.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { cleanupOutput, getCommandOutput, getParams } from '../helpers.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const indexEntryPoint = join(process.cwd(), 'packages/cli/lib/index.js');
const testPath = join(__dirname, 'project');
const snapshots = join(__dirname, '__snapshots__');

// The CLI records in the home folder that it showed the warning about the paths of a config.
let home: string;
const homeEnv = () => ({ HOME: home, USERPROFILE: home });

function run(args: string[]) {
  return cleanupOutput(
    getCommandOutput(getParams(indexEntryPoint, args), { testPath, env: homeEnv() })
  );
}

describe('config-ref', () => {
  beforeEach(() => {
    home = mkdtempSync(join(tmpdir(), 'config-ref-home-'));
  });

  afterEach(() => {
    rmSync(home, { recursive: true, force: true });
    for (const written of ['config/generated', 'out', 'redocly-file-url.yaml']) {
      rmSync(join(testPath, written), { recursive: true, force: true });
    }
  });

  test('check-config accepts the referenced config', async () => {
    await expect(run(['check-config'])).toMatchFileSnapshot(join(snapshots, 'check-config.txt'));
  });

  test('lint finds every api root', async () => {
    await expect(run(['lint'])).toMatchFileSnapshot(join(snapshots, 'lint.txt'));
  });

  test('bundle writes each output and applies the overlays', async () => {
    await expect(run(['bundle'])).toMatchFileSnapshot(join(snapshots, 'bundle.txt'));
    for (const api of ['cafe', 'cafe-nested']) {
      expect(
        readFileSync(join(testPath, `config/generated/${api}.yaml`), 'utf8'),
        api
      ).not.toContain('/stats');
    }
    for (const api of ['orders', 'menu', 'archive', 'remote']) {
      expect(existsSync(join(testPath, `config/generated/${api}.yaml`)), api).toBe(true);
    }
  });

  test.each([
    ['cafe', 'Cafe API template'],
    ['orders', 'Root template'],
    ['cafe-nested', 'Nested cafe template'],
  ])('build-docs %s uses the htmlTemplate of its level', (api, title) => {
    run(['build-docs', api, '-o', `out/${api}.html`]);
    expect(readFileSync(join(testPath, `out/${api}.html`), 'utf8')).toContain(
      `<title>${title}</title>`
    );
  });

  test('lint and bundle follow a $ref that is a file URL', async () => {
    const apiConfig = pathToFileURL(join(testPath, 'config/apis/orders/config.yaml')).href;
    writeFileSync(
      join(testPath, 'redocly-file-url.yaml'),
      `extends:\n  - recommended\napis:\n  file-url:\n    $ref: ${apiConfig}\n`
    );
    await expect(run(['lint', '--config', 'redocly-file-url.yaml'])).toMatchFileSnapshot(
      join(snapshots, 'lint-file-url.txt')
    );
    run(['bundle', '--config', 'redocly-file-url.yaml']);
    expect(readFileSync(join(testPath, 'config/generated/orders.yaml'), 'utf8')).not.toContain(
      '/stats'
    );
  });

  test('recheck reads the markdoc tags file', async () => {
    await expect(run(['recheck', 'docs'])).toMatchFileSnapshot(join(snapshots, 'recheck.txt'));
  });

  test('generate-client writes the client, the setup and the composed cli', () => {
    run(['generate-client']);
    expect(readFileSync(join(testPath, 'config/generated/client/cafe.ts'), 'utf8')).toContain(
      'https://setup.example.com'
    );
    expect(existsSync(join(testPath, 'config/generated/bin/cafe.ts'))).toBe(true);
  }, 60_000);

  describe('warning about the paths in a referenced config file', () => {
    const WARNING =
      'Your config has a $ref to a file in another folder: check the paths in that file.';
    let project: string;

    beforeEach(() => {
      project = mkdtempSync(join(tmpdir(), 'config-ref-'));
    });

    afterEach(() => {
      rmSync(project, { recursive: true, force: true });
    });

    const checkConfig = (files: Record<string, string>) => {
      for (const [name, content] of Object.entries(files)) {
        mkdirSync(dirname(join(project, name)), { recursive: true });
        writeFileSync(join(project, name), content);
      }
      return getCommandOutput(getParams(indexEntryPoint, ['check-config']), {
        testPath: project,
        env: homeEnv(),
      });
    };

    test('shows once for a $ref to a file in another folder', () => {
      const files = {
        'redocly.yaml': 'rules:\n  $ref: ./config/rules.yaml\n',
        'config/rules.yaml': 'info-license: warn\n',
      };

      expect(checkConfig(files)).toContain(WARNING);
      expect(checkConfig(files)).not.toContain(WARNING);
    });

    test.each([
      [
        'a $ref to a file in the folder of the root config',
        {
          'redocly.yaml': 'rules:\n  $ref: ./rules.yaml\n',
          'rules.yaml': 'info-license: warn\n',
        },
      ],
      [
        'a file from another folder listed in extends',
        {
          'redocly.yaml': 'extends:\n  - ./config/base.yaml\n',
          'config/base.yaml': 'rules:\n  info-license: warn\n',
        },
      ],
    ])('stays quiet for %s', (_what, files) => {
      expect(checkConfig(files)).not.toContain(WARNING);
    });
  });
});

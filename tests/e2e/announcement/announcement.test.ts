import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { getCommandOutput } from '../helpers.js';

const indexEntryPoint = join(process.cwd(), 'packages/cli/lib/index.js');
const { version } = JSON.parse(readFileSync('packages/cli/package.json', 'utf-8'));
// The tests pipe the output, so this makes the CLI see a terminal.
const terminalStderr = ['--import', 'data:text/javascript,process.stderr.isTTY=true'];

describe('announcement', () => {
  let home: string;
  let temp: string;

  beforeEach(() => {
    home = mkdtempSync(join(tmpdir(), 'announcement-home-'));
    temp = mkdtempSync(join(tmpdir(), 'announcement-temp-'));
    // A fresh cache of the latest version keeps the update notifier quiet and offline.
    writeFileSync(join(temp, 'redocly-cli-version'), version);
  });

  afterEach(() => {
    rmSync(home, { recursive: true, force: true });
    rmSync(temp, { recursive: true, force: true });
  });

  test('shows the announcement in a terminal on the first run only', () => {
    expect(
      getCommandOutput([...terminalStderr, indexEntryPoint, 'check-config'], {
        testPath: home,
        env: { HOME: home, TMPDIR: temp, NODE_ENV: '', CI: '' },
      })
    ).toMatchInlineSnapshot(`
      "

          ╔═════════════════════════════════════════════════════════════════════╗
          ║                                                                     ║
          ║  New: find breaking changes in your API before you release it.      ║
          ║                                                                     ║
          ║    redocly diff main:openapi.yaml openapi.yaml                      ║
          ║                                                                     ║
          ║  The command compares two API descriptions: files, URLs,            ║
          ║  or Git revisions. It rates each change as major, minor, or patch.  ║
          ║                                                                     ║
          ║  Docs: https://redocly.com/docs/cli/commands/diff                   ║
          ║                                                                     ║
          ╚═════════════════════════════════════════════════════════════════════╝


      Exit code: 0"
    `);
    expect(
      getCommandOutput([...terminalStderr, indexEntryPoint, 'check-config'], {
        testPath: home,
        env: { HOME: home, TMPDIR: temp, NODE_ENV: '', CI: '' },
      })
    ).toMatchInlineSnapshot(`
      "

      Exit code: 0"
    `);
  });

  describe('notice about the paths in included config files', () => {
    const NOTICE = 'Your config includes a file from another folder: check the paths in it.';
    const writeFiles = (files: Record<string, string>) => {
      for (const [name, content] of Object.entries(files)) {
        mkdirSync(dirname(join(home, name)), { recursive: true });
        writeFileSync(join(home, name), content);
      }
    };
    const checkConfig = () =>
      getCommandOutput([...terminalStderr, indexEntryPoint, 'check-config'], {
        testPath: home,
        env: { HOME: home, TMPDIR: temp, NODE_ENV: '', CI: '' },
      });

    test.each([
      [
        'included with $ref',
        {
          'redocly.yaml': 'rules:\n  $ref: ./config/rules.yaml\n',
          'config/rules.yaml': 'info-license: warn\n',
        },
      ],
      [
        'listed in extends',
        {
          'redocly.yaml': 'extends:\n  - ./config/base.yaml\n',
          'config/base.yaml': 'rules:\n  info-license: warn\n',
        },
      ],
    ])('shows it once for a file from another folder %s', (_how, files) => {
      writeFiles(files);

      expect(checkConfig()).toContain(NOTICE);
      expect(checkConfig()).not.toContain(NOTICE);
    });

    test('stays quiet for a file included from the folder of the root config', () => {
      writeFiles({
        'redocly.yaml': 'rules:\n  $ref: ./rules.yaml\n',
        'rules.yaml': 'info-license: warn\n',
      });

      expect(checkConfig()).not.toContain(NOTICE);
    });
  });
});

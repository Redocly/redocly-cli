import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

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

          ╔══════════════════════════════════════════════════════════════════════════════════════════╗
          ║                                                                                          ║
          ║  Paths in config files included with $ref are now resolved differently.                  ║
          ║  A relative path is resolved relative to the file it is written in,                      ║
          ║  not to the root config file.                                                            ║
          ║  If such a file is in another folder, update its paths.                                  ║
          ║  Learn more: https://redocly.com/docs/cli/configuration#split-up-the-configuration-file  ║
          ║                                                                                          ║
          ║  Redocly CLI installs the Redocly skills for AI coding agents:                           ║
          ║                                                                                          ║
          ║    redocly-cli         lint, bundle, build docs, test, and more                          ║
          ║    redocly-lint-rules  write lint rules and plugins                                      ║
          ║    recheck-lint        lint the Markdown that the agent changed                          ║
          ║    recheck-config      set up recheck in redocly.yaml                                    ║
          ║    redocly             set up, write, and publish docs                                   ║
          ║    redocly-api-docs    add and change API reference docs                                 ║
          ║    redocly-authoring   write pages, navigation, and Markdoc tags                         ║
          ║                                                                                          ║
          ║  Install them in your project: \`redocly skills\`.                                         ║
          ║  Docs: https://redocly.com/docs/cli/commands/skills                                      ║
          ║                                                                                          ║
          ╚══════════════════════════════════════════════════════════════════════════════════════════╝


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
});

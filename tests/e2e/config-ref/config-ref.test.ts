import { existsSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { getCommandOutput, getParams } from '../helpers.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const indexEntryPoint = join(process.cwd(), 'packages/cli/lib/index.js');
const testPath = join(__dirname, 'project');

function run(args: string[]) {
  return getCommandOutput(getParams(indexEntryPoint, args), { testPath });
}

describe('config-ref', () => {
  afterEach(() => {
    rmSync(join(testPath, 'generated'), { recursive: true, force: true });
  });

  test('bundle reads the root and the overlay and writes the output from the folder of the referenced file', () => {
    run(['bundle']);
    const bundled = readFileSync(join(testPath, 'generated/orders.yaml'), 'utf8');
    expect(bundled).toContain('/orders');
    expect(bundled).not.toContain('/stats');
  });

  test('bundle follows a $ref over https', () => {
    run(['bundle', '--config', 'redocly-remote.yaml']);
    expect(existsSync(join(testPath, 'generated/remote.yaml'))).toBe(true);
  });
});

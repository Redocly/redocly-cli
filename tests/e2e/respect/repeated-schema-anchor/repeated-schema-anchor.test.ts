import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { getCommandOutput, getParams } from '../../helpers.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

test('should check the inputs and the response against schemas that repeat an anchor', () => {
  const indexEntryPoint = join(process.cwd(), 'packages/cli/lib/index.js');
  const fixturesPath = join(__dirname, 'repeated-schema-anchor.arazzo.yaml');
  const args = getParams(indexEntryPoint, ['respect', fixturesPath, '--input', 'limit=abc']);

  const result = getCommandOutput(args);
  expect(result).toMatchSnapshot();
}, 60_000);

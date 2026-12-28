import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { getCommandOutput, getParams } from '../../helpers.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

test('should send the inputs declared inside allOf and then, and mask the secret ones', () => {
  const indexEntryPoint = join(process.cwd(), 'packages/cli/lib/index.js');
  const fixturesPath = join(__dirname, 'inputs-schema-composition.arazzo.yaml');
  const args = getParams(indexEntryPoint, [
    'respect',
    fixturesPath,
    '--verbose',
    '--input',
    '{"search":"mermaid-treasure-latte","apiKey":"cafe-key-1","pin":"pin-4242","extra":"ignored"}',
  ]);

  const result = getCommandOutput(args, { env: { CAFE_MENU_TAG: 'from-env' } });
  expect(result).toMatchSnapshot();
}, 60_000);

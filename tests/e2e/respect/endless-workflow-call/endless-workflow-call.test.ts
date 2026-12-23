import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { getCommandOutput, getParams } from '../../helpers.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

test('should fail the step that repeats a workflow call without a request step in between', () => {
  const indexEntryPoint = join(process.cwd(), 'packages/cli/lib/index.js');
  const fixturesPath = join(__dirname, 'endless-workflow-call.arazzo.yaml');
  const args = getParams(indexEntryPoint, ['respect', fixturesPath, '--workflow', 'list-menu']);

  const result = getCommandOutput(args);
  expect(result).toMatchSnapshot();
}, 60_000);

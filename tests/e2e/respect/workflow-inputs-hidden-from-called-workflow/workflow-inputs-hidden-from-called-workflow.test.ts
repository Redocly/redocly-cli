import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { getCommandOutput, getParams } from '../../helpers.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

test('should not pass the inputs of a workflow to a workflow that its step calls without them', () => {
  const indexEntryPoint = join(process.cwd(), 'packages/cli/lib/index.js');
  const fixturesPath = join(__dirname, 'workflow-inputs-hidden-from-called-workflow.arazzo.yaml');
  const args = getParams(indexEntryPoint, ['respect', fixturesPath, '--workflow', 'browse-menu']);

  const result = getCommandOutput(args);
  expect(result).toMatchSnapshot();
}, 60_000);

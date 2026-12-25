import { outdent } from 'outdent';

import { parseYamlToDocument } from '../../__tests__/utils.js';
import { createConfig } from '../config/index.js';
import { lintDocument } from '../lint.js';
import { BaseResolver } from '../resolve.js';

describe('lint with empty values', () => {
  it.each([
    ['servers', 'no-server-variables-empty-enum'],
    ['tags', 'operation-tag-defined'],
    ['tags', 'tags-alphabetical'],
  ])('should report an empty item in %s', async (field, rule) => {
    const document = parseYamlToDocument(
      outdent`
        openapi: 3.1.0
        ${field}:
          -
          -
      `,
      'cafe.yaml'
    );

    const results = await lintDocument({
      externalRefResolver: new BaseResolver(),
      document,
      config: await createConfig({ rules: { struct: 'error', [rule]: 'error' } }),
    });

    expect(results.map(({ ruleId }) => ruleId)).toContain('struct');
  });
});

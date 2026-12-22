import type { ApiModel } from '../../../intermediate-representation/model.js';
import { pythonType } from '../types.js';

const model = { schemas: [] } as unknown as ApiModel;

describe('pythonType', () => {
  it('keeps the integer wire type of an inline integer enum', () => {
    expect(
      pythonType({ kind: 'enum', values: [1, 2, 3], scalar: 'integer' }, 'string', model)
    ).toBe('int');
  });
});

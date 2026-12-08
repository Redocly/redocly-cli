import { pythonType } from '../types.js';

describe('pythonType', () => {
  it('keeps the integer wire type of an inline integer enum', () => {
    expect(pythonType({ kind: 'enum', values: [1, 2, 3], scalar: 'integer' })).toBe('int');
  });
});

import { goType } from '../types.js';

describe('goType', () => {
  it('keeps the integer wire type of an inline integer enum', () => {
    expect(goType({ kind: 'enum', values: [1, 2, 3], scalar: 'integer' })).toBe('int64');
  });
});

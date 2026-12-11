import { checkPathCasing } from '../path-casing.js';

describe('checkPathCasing', () => {
  it('reports nothing for a path to a parent folder', () => {
    expect(checkPathCasing('..', '/cafe/schemas')).toBeUndefined();
  });
});

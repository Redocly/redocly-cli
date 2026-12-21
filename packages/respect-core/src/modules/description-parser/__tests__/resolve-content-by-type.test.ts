import { resolveContentByType } from '../resolve-content-by-type.js';

describe('resolveContentByType', () => {
  it('should return undefined when content is undefined', () => {
    expect(resolveContentByType(undefined, 'application/json')).toBeUndefined();
  });

  it('should return exact match by content type', () => {
    const content = {
      'application/json': { schema: { type: 'object' } },
      'text/plain': { schema: { type: 'string' } },
    };
    expect(resolveContentByType(content, 'application/json')).toEqual({
      schema: { type: 'object' },
    });
  });

  it('should match */* wildcard pattern', () => {
    const content = {
      '*/*': { schema: { type: 'string' } },
    };
    expect(resolveContentByType(content, 'application/json')).toEqual({
      schema: { type: 'string' },
    });
    expect(resolveContentByType(content, 'text/plain')).toEqual({
      schema: { type: 'string' },
    });
  });

  it('should match type/* wildcard pattern', () => {
    const content = {
      'application/*': { schema: { type: 'object' } },
    };
    expect(resolveContentByType(content, 'application/json')).toEqual({
      schema: { type: 'object' },
    });
    expect(resolveContentByType(content, 'application/xml')).toEqual({
      schema: { type: 'object' },
    });
    expect(resolveContentByType(content, 'text/plain')).toBeUndefined();
  });

  it('should prefer exact match over wildcard', () => {
    const content = {
      'application/json': { schema: { type: 'object' } },
      '*/*': { schema: { type: 'string' } },
    };
    expect(resolveContentByType(content, 'application/json')).toEqual({
      schema: { type: 'object' },
    });
  });

  it('should return undefined when no pattern matches', () => {
    const content = {
      'application/json': { schema: { type: 'object' } },
      'text/*': { schema: { type: 'string' } },
    };
    expect(resolveContentByType(content, 'image/png')).toBeUndefined();
  });

  it('should return the most specific wildcard when multiple wildcards match', () => {
    const content = {
      '*/*': { schema: { type: 'string' } },
      'application/*': { schema: { type: 'object' } },
    };
    const result = resolveContentByType(content, 'application/json');
    expect(result).toEqual({ schema: { type: 'object' } });
  });

  it('should match */subtype wildcard pattern', () => {
    const content = {
      '*/json': { schema: { type: 'object' } },
    };
    expect(resolveContentByType(content, 'application/json')).toEqual({
      schema: { type: 'object' },
    });
    expect(resolveContentByType(content, 'text/json')).toEqual({
      schema: { type: 'object' },
    });
    expect(resolveContentByType(content, 'application/xml')).toBeUndefined();
  });

  it('should match content type case-insensitively', () => {
    const content = {
      'Application/JSON': { schema: { type: 'object' } },
    };
    expect(resolveContentByType(content, 'application/json')).toEqual({
      schema: { type: 'object' },
    });
  });

  it('should match a content key with parameters case-insensitively', () => {
    const content = {
      'application/json; charset=utf-8': { schema: { type: 'object' } },
    };
    expect(resolveContentByType(content, 'application/json; charset=UTF-8')).toEqual({
      schema: { type: 'object' },
    });
  });

  it('should match the exact key regardless of the whitespace around the semicolon', () => {
    const content = {
      'application/json': { schema: { type: 'string' } },
      'application/json; charset=utf-8': { schema: { type: 'object' } },
    };
    expect(resolveContentByType(content, 'application/json;charset=UTF-8')).toEqual({
      schema: { type: 'object' },
    });
  });
});

import type { ApiModel, SchemaModel } from '../../../intermediate-representation/model.js';
import { phpType } from '../types.js';

const STRING: SchemaModel = { kind: 'scalar', scalar: 'string' };

const INT: SchemaModel = { kind: 'scalar', scalar: 'integer' };

function model(schemas: Record<string, SchemaModel>): ApiModel {
  return {
    title: 'Cafe',
    version: '1.0.0',
    services: [],
    schemas: Object.entries(schemas).map(([name, schema]) => ({ name, schema })),
    securitySchemes: [],
  } as unknown as ApiModel;
}

describe('phpType — unions', () => {
  const ENUM: SchemaModel = { kind: 'enum', values: ['a', 'b'], scalar: 'string' };
  const base = model({
    Kind: ENUM,
    Order: { kind: 'object', properties: [] },
  });

  it('renders a union of expressible members as a native PHP 8.1 union', () => {
    expect(phpType({ kind: 'union', members: [STRING, INT] }, base)).toBe('string|int');
    expect(
      phpType(
        {
          kind: 'union',
          members: [
            { kind: 'ref', name: 'Kind' },
            { kind: 'array', items: STRING },
          ],
        },
        base
      )
    ).toBe('string|array');
    // A class member is the decoded array.
    expect(
      phpType({ kind: 'union', members: [{ kind: 'ref', name: 'Order' }, STRING] }, base)
    ).toBe('array|string');
  });

  it('expresses nullability as |null inside a union — PHP forbids mixing ? with |', () => {
    const type = phpType({ kind: 'union', members: [STRING, INT, { kind: 'null' }] }, base);
    expect(type).toBe('string|int|null');
    expect(type.startsWith('?')).toBe(false);
    // A single nullable type keeps the shorthand.
    expect(phpType({ kind: 'union', members: [STRING, { kind: 'null' }] }, base)).toBe('?string');
  });

  it('widens a nullable discriminated union with array without the ? shorthand', () => {
    const pets = model({
      Cat: { kind: 'object', properties: [] },
      Pet: {
        kind: 'union',
        members: [{ kind: 'ref', name: 'Cat' }, { kind: 'null' }],
        discriminator: { propertyName: 'kind', mapping: [{ value: 'cat', schemaName: 'Cat' }] },
      },
    });
    expect(phpType({ kind: 'ref', name: 'Pet' }, pets)).toBe('Cat|array|null');
  });

  it('names each type once when a member of a discriminated union is itself a union', () => {
    const events = model({
      Click: { kind: 'object', properties: [] },
      Other: { kind: 'union', members: [{ kind: 'ref', name: 'Click' }, STRING] },
      Event: {
        kind: 'union',
        members: [
          { kind: 'ref', name: 'Click' },
          { kind: 'ref', name: 'Other' },
        ],
        discriminator: {
          propertyName: 'kind',
          mapping: [
            { value: 'click', schemaName: 'Click' },
            { value: 'other', schemaName: 'Other' },
          ],
        },
      },
    });
    expect(phpType({ kind: 'ref', name: 'Event' }, events)).toBe('Click|array|string');
  });

  it('falls back to mixed when a member has no PHP type — mixed cannot be a union member', () => {
    const withInlineObject: SchemaModel = {
      kind: 'union',
      members: [STRING, { kind: 'object', properties: [] }],
    };
    expect(phpType(withInlineObject, base)).toBe('mixed');
    expect(phpType({ kind: 'union', members: [STRING, { kind: 'unknown' }] }, base)).toBe('mixed');
  });

  it('deduplicates members that map to the same PHP type', () => {
    expect(phpType({ kind: 'union', members: [STRING, ENUM] }, base)).toBe('string');
  });
});

describe('phpType — enums', () => {
  it('keeps the integer wire type of an inline integer enum', () => {
    expect(phpType({ kind: 'enum', values: [1, 2, 3], scalar: 'integer' }, model({}))).toBe('int');
  });
});

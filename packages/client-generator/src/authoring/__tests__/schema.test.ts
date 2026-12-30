import type { ApiModel, SchemaModel } from '../../intermediate-representation/index.js';
import {
  discriminatorCases,
  schemaAtPointer,
  docText,
  enumValues,
  flattenAllOf,
  isNullable,
  liftInlineAllOf,
  unwrapNullable,
} from '../schema.js';

const STRING: SchemaModel = { kind: 'scalar', scalar: 'string' };

function model(schemas: Record<string, SchemaModel>): ApiModel {
  return {
    title: 't',
    version: '1',
    services: [],
    schemas: Object.entries(schemas).map(([name, schema]) => ({ name, schema })),
    securitySchemes: [],
  } as unknown as ApiModel;
}

describe('flattenAllOf', () => {
  it('merges intersection members across refs; later members win on property conflicts', () => {
    const collection: SchemaModel = {
      kind: 'object',
      properties: [
        { name: 'offset', schema: { kind: 'scalar', scalar: 'integer' }, required: false },
        { name: 'kind', schema: STRING, required: false },
      ],
    };
    const listPage: SchemaModel = {
      kind: 'intersection',
      members: [
        { kind: 'ref', name: 'Collection' },
        {
          kind: 'object',
          properties: [
            { name: 'items', schema: { kind: 'array', items: STRING }, required: true },
            { name: 'kind', schema: { kind: 'literal', value: 'list' }, required: true },
          ],
        },
      ],
    };
    const flat = flattenAllOf(listPage, model({ Collection: collection }))!;
    const names = flat.properties.map((property) => property.name);
    expect(names).toEqual(['offset', 'kind', 'items']);
    const kind = flat.properties.find((property) => property.name === 'kind')!;
    expect(kind.schema).toEqual({ kind: 'literal', value: 'list' });
    expect(kind.required).toBe(true);
  });

  it('flattens a plain object and nested intersections; bails to undefined on a scalar member', () => {
    const object: SchemaModel = { kind: 'object', properties: [] };
    expect(flattenAllOf(object, model({}))).toEqual({ properties: [], description: undefined });
    const withScalar: SchemaModel = { kind: 'intersection', members: [object, STRING] };
    expect(flattenAllOf(withScalar, model({}))).toBeUndefined();
    const nested: SchemaModel = {
      kind: 'intersection',
      members: [{ kind: 'intersection', members: [object] }],
    };
    expect(flattenAllOf(nested, model({}))).toEqual({ properties: [], description: undefined });
  });
});

describe('discriminatorCases', () => {
  it('returns the neutral dispatch table with each case schema resolved', () => {
    const cat: SchemaModel = { kind: 'object', properties: [] };
    const union: SchemaModel = {
      kind: 'union',
      members: [{ kind: 'ref', name: 'Cat' }],
      discriminator: { propertyName: 'petType', mapping: [{ value: 'cat', schemaName: 'Cat' }] },
    };
    expect(discriminatorCases(union, model({ Cat: cat }))).toEqual({
      property: 'petType',
      cases: [{ value: 'cat', schemaName: 'Cat', schema: cat }],
    });
    expect(discriminatorCases({ kind: 'union', members: [] }, model({}))).toBeUndefined();
  });
});

describe('nullability and enums', () => {
  it('detects and strips null union members', () => {
    const nullable: SchemaModel = { kind: 'union', members: [STRING, { kind: 'null' }] };
    expect(isNullable(nullable)).toBe(true);
    expect(unwrapNullable(nullable)).toEqual(STRING);
    expect(isNullable(STRING)).toBe(false);
    expect(unwrapNullable(STRING)).toBe(STRING);
  });

  it('extracts enum values with SCREAMING member-name suggestions', () => {
    const status: SchemaModel = {
      kind: 'enum',
      values: ['in-progress', 'done', 404],
      scalar: 'string',
    };
    expect(enumValues(status)).toEqual({
      values: ['in-progress', 'done', 404],
      scalar: 'string',
      memberNames: ['IN_PROGRESS', 'DONE', 'VALUE_404'],
    });
    expect(enumValues(STRING)).toBeUndefined();
  });

  it('keeps every member name usable: negatives, decimals, folds, and the empty string', () => {
    // `VALUE_-1 = -1` is a SyntaxError in Python — the names must survive any value.
    const votes: SchemaModel = { kind: 'enum', values: [-1, 1, 1.5, 15], scalar: 'number' };
    expect(enumValues(votes)?.memberNames).toEqual([
      'VALUE_MINUS_1',
      'VALUE_1',
      'VALUE_1_5',
      'VALUE_15',
    ]);
    // Two values folding to one name stay distinct, and an empty value still gets a member.
    const folds: SchemaModel = { kind: 'enum', values: ['a-b', 'a b', ''], scalar: 'string' };
    expect(enumValues(folds)?.memberNames).toEqual(['A_B', 'A_B_2', '_']);
  });
});

describe('docText', () => {
  it('normalizes a description into trimmed lines, dropping blank edges', () => {
    expect(docText('  First line.\r\n\r\nSecond.\n')).toEqual(['First line.', '', 'Second.']);
    expect(docText(undefined)).toEqual([]);
  });
});

describe('schemaAtPointer', () => {
  it('walks object properties, arrays, records, and intersections through refs', () => {
    const order: SchemaModel = {
      kind: 'object',
      properties: [{ name: 'id', schema: STRING, required: true }],
    };
    const page: SchemaModel = {
      kind: 'intersection',
      members: [
        {
          kind: 'object',
          properties: [
            {
              name: 'items',
              schema: { kind: 'array', items: { kind: 'ref', name: 'Order' } },
              required: true,
            },
          ],
        },
      ],
    };
    const m = model({ Order: order, Page: page });
    expect(schemaAtPointer({ kind: 'ref', name: 'Page' }, '/items/0', m)).toEqual(order);
    expect(schemaAtPointer(page, '/items', m)).toEqual({
      kind: 'array',
      items: { kind: 'ref', name: 'Order' },
    });
    expect(schemaAtPointer(page, '/missing', m)).toBeUndefined();
    expect(schemaAtPointer(page, 'items', m)).toBeUndefined();
    expect(schemaAtPointer(page, '', m)).toEqual(page);
  });
});

describe('liftInlineAllOf', () => {
  it('lifts flattenable inline intersections in properties, arrays, records, nullables, params, bodies, and responses without mutating input', () => {
    const money: SchemaModel = {
      kind: 'object',
      properties: [
        { name: 'amount', schema: { kind: 'scalar', scalar: 'number' }, required: true },
        { name: 'currency', schema: STRING, required: true },
      ],
    };
    const inlineTax: SchemaModel = {
      kind: 'intersection',
      description: 'Total with tax breakdown.',
      members: [
        { kind: 'ref', name: 'Money' },
        {
          kind: 'object',
          properties: [{ name: 'tax', schema: { kind: 'scalar', scalar: 'number' }, required: true }],
        },
      ],
    };
    const inlineLine: SchemaModel = {
      kind: 'intersection',
      members: [
        { kind: 'ref', name: 'Money' },
        { kind: 'object', properties: [{ name: 'sku', schema: STRING, required: true }] },
      ],
    };
    const inlineAdjustment: SchemaModel = {
      kind: 'intersection',
      members: [
        { kind: 'ref', name: 'Money' },
        { kind: 'object', properties: [{ name: 'reason', schema: STRING, required: true }] },
      ],
    };
    const nonFlattenable: SchemaModel = {
      kind: 'intersection',
      members: [
        { kind: 'ref', name: 'Money' },
        {
          kind: 'union',
          members: [
            { kind: 'object', properties: [{ name: 'a', schema: STRING, required: true }] },
            { kind: 'object', properties: [{ name: 'b', schema: { kind: 'scalar', scalar: 'integer' }, required: true }] },
          ],
        },
      ],
    };

    const rawModel: ApiModel = {
      title: 'Shop',
      version: '1.0.0',
      schemas: [
        { name: 'Money', schema: money },
        {
          name: 'Order',
          schema: {
            kind: 'object',
            properties: [
              { name: 'total', schema: inlineTax, required: true },
              { name: 'discount', schema: { kind: 'union', members: [inlineTax, { kind: 'null' }] }, required: false },
              { name: 'lines', schema: { kind: 'array', items: inlineLine }, required: true },
              { name: 'adjustments', schema: { kind: 'record', value: inlineAdjustment }, required: false },
              { name: 'mixed', schema: nonFlattenable, required: false },
            ],
          },
        },
        // Collision seed to ensure disambiguation against existing names
        { name: 'OrderTotal', schema: money },
      ],
      services: [
        {
          name: 'Orders',
          operations: [
            {
              name: 'createOrder',
              method: 'POST',
              path: '/orders',
              pathParams: [],
              queryParams: [
                {
                  name: 'filter',
                  required: false,
                  schema: {
                    kind: 'intersection',
                    members: [
                      { kind: 'ref', name: 'Money' },
                      { kind: 'object', properties: [{ name: 'tag', schema: STRING, required: false }] },
                    ],
                  },
                },
              ],
              headerParams: [],
              cookieParams: [],
              requestBody: {
                required: true,
                contentType: 'application/json',
                schema: {
                  kind: 'intersection',
                  members: [
                    { kind: 'ref', name: 'Order' },
                    { kind: 'object', properties: [{ name: 'idempotencyKey', schema: STRING, required: true }] },
                  ],
                },
              },
              successResponses: [
                {
                  statusCode: 201,
                  contentType: 'application/json',
                  schema: {
                    kind: 'intersection',
                    members: [
                      { kind: 'ref', name: 'Order' },
                      { kind: 'object', properties: [{ name: 'createdAt', schema: STRING, required: true }] },
                    ],
                  },
                },
              ],
              errorResponses: [],
              security: [],
            },
          ],
        },
      ],
      securitySchemes: [],
    } as unknown as ApiModel;

    const lifted = liftInlineAllOf(rawModel);
    expect(lifted).not.toBe(rawModel);
    // Input must remain untouched for generators that handle intersections natively (ts/zod).
    const rawOrder = rawModel.schemas[1].schema;
    expect(rawOrder.kind === 'object' && rawOrder.properties[0].schema.kind).toBe('intersection');
    expect(rawModel.schemas).toHaveLength(3);

    const names = lifted.schemas.map((s) => s.name);
    expect(names).toContain('OrderTotal2');
    expect(names).toContain('OrderDiscount');
    expect(names).toContain('OrderLinesItem');
    expect(names).toContain('OrderAdjustmentsValue');
    expect(names).toContain('CreateOrderFilter');
    expect(names).toContain('CreateOrderRequest');
    expect(names).toContain('CreateOrderResponse');

    const liftedOrder = lifted.schemas.find((s) => s.name === 'Order')!.schema;
    expect(liftedOrder.kind).toBe('object');
    // Models lifted from `Order` must precede `Order` so declaration-order emitters avoid forward references.
    const orderIdx = names.indexOf('Order');
    expect(names.indexOf('OrderTotal2')).toBeLessThan(orderIdx);
    expect(names.indexOf('OrderDiscount')).toBeLessThan(orderIdx);
    expect(names.indexOf('OrderLinesItem')).toBeLessThan(orderIdx);
    expect(names.indexOf('OrderAdjustmentsValue')).toBeLessThan(orderIdx);
    if (liftedOrder.kind !== 'object') {
      throw new Error('expected lifted Order schema to be an object');
    }
    expect(liftedOrder.properties.find((p) => p.name === 'total')?.schema).toEqual({
      kind: 'ref',
      name: 'OrderTotal2',
    });
    expect(liftedOrder.properties.find((p) => p.name === 'discount')?.schema).toEqual({
      kind: 'union',
      members: [{ kind: 'ref', name: 'OrderDiscount' }, { kind: 'null' }],
    });
    expect(liftedOrder.properties.find((p) => p.name === 'lines')?.schema).toEqual({
      kind: 'array',
      items: { kind: 'ref', name: 'OrderLinesItem' },
    });
    expect(liftedOrder.properties.find((p) => p.name === 'adjustments')?.schema).toEqual({
      kind: 'record',
      value: { kind: 'ref', name: 'OrderAdjustmentsValue' },
    });
    // Non-flattenable intersections remain untouched rather than lifting half-broken models.
    expect(liftedOrder.properties.find((p) => p.name === 'mixed')?.schema.kind).toBe(
      'intersection'
    );

    const op = lifted.services[0].operations[0];
    expect(op.queryParams[0].schema).toEqual({ kind: 'ref', name: 'CreateOrderFilter' });
    expect(op.requestBody?.schema).toEqual({ kind: 'ref', name: 'CreateOrderRequest' });
    expect(op.successResponses[0].schema).toEqual({ kind: 'ref', name: 'CreateOrderResponse' });
  });

  it('returns the exact same model reference when there are no flattenable inline intersections', () => {
    const plain = model({
      User: {
        kind: 'object',
        properties: [{ name: 'name', schema: STRING, required: true }],
      },
      Composite: {
        kind: 'intersection',
        members: [
          { kind: 'ref', name: 'User' },
          { kind: 'object', properties: [{ name: 'role', schema: STRING, required: true }] },
        ],
      },
    });
    expect(liftInlineAllOf(plain)).toBe(plain);
  });

  it('avoids reserved module and SDK runtime names such as ApiError when allocating lifted models', () => {
    const base: SchemaModel = {
      kind: 'object',
      properties: [{ name: 'code', schema: STRING, required: true }],
    };
    const inlineAllOf = (propName: string): SchemaModel => ({
      kind: 'intersection',
      members: [
        { kind: 'ref', name: 'Base' },
        {
          kind: 'object',
          properties: [{ name: propName, schema: STRING, required: true }],
        },
      ],
    });
    const m = model({
      Base: base,
      Api: {
        kind: 'object',
        properties: [
          { name: 'error', schema: inlineAllOf('message'), required: false },
          { name: 'timeoutError', schema: inlineAllOf('timeoutMs'), required: false },
        ],
      },
      L: {
        kind: 'object',
        properties: [{ name: 'ist', schema: inlineAllOf('item'), required: false }],
      },
      Config: {
        kind: 'object',
        properties: [{ name: 'model', schema: inlineAllOf('variant'), required: false }],
      },
      Orderfee: base,
      Order: {
        kind: 'object',
        properties: [{ name: 'fee', schema: inlineAllOf('amount'), required: false }],
      },
      Value: {
        kind: 'object',
        properties: [{ name: 'error', schema: inlineAllOf('code'), required: false }],
      },
      Type: {
        kind: 'object',
        properties: [{ name: 'error', schema: inlineAllOf('detail'), required: false }],
      },
      T: {
        kind: 'object',
        properties: [{ name: 'data', schema: inlineAllOf('payload'), required: false }],
      },
    });

    const lifted = liftInlineAllOf(m);
    const names = lifted.schemas.map((s) => s.name);
    expect(names).not.toContain('ApiError');
    expect(names).not.toContain('ApiTimeoutError');
    expect(names).not.toContain('List');
    expect(names).not.toContain('ConfigModel');
    expect(names).not.toContain('OrderFee');
    expect(names).not.toContain('ValueError');
    expect(names).not.toContain('TypeError');
    expect(names).not.toContain('TData');
    expect(names).toContain('ApiError2');
    expect(names).toContain('ApiTimeoutError2');
    expect(names).toContain('LIst2');
    expect(names).toContain('ConfigModel2');
    expect(names).toContain('OrderFee2');
    expect(names).toContain('ValueError2');
    expect(names).toContain('TypeError2');
    expect(names).toContain('TData2');
  });

  it('checks optional target-language aliases when checking collisions', () => {
    const m = model({
      Base: { kind: 'object', properties: [{ name: 'id', schema: STRING, required: true }] },
      N3DX: { kind: 'object', properties: [{ name: 'ok', schema: STRING, required: true }] },
      _3D: {
        kind: 'object',
        properties: [
          {
            name: 'x',
            schema: {
              kind: 'intersection',
              members: [
                { kind: 'ref', name: 'Base' },
                { kind: 'object', properties: [{ name: 'v', schema: STRING, required: false }] },
              ],
            },
            required: false,
          },
        ],
      },
    });
    const lifted = liftInlineAllOf(m, {
      aliases: (name) => (/^\d/.test(name) ? [`N${name}`] : [name]),
    });
    const names = lifted.schemas.map((s) => s.name);
    expect(names).toContain('3Dx2');
    expect(names).not.toContain('3Dx');
  });
});

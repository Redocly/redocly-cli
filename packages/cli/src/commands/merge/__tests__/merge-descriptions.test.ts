import type { Oas3Definition, Oas3MediaType, Oas3Schema, OasRef } from '@redocly/openapi-core';

import { mergeDescriptions } from '../merge-descriptions.js';

function orders(content: Record<string, Oas3MediaType<Oas3Schema>>): Oas3Definition {
  return {
    openapi: '3.0.3',
    paths: {
      '/orders': { get: { responses: { '200': { description: 'Orders', content } } } },
    },
  };
}

describe('mergeDescriptions', () => {
  it('uses each partial description of a shared recursive model without adding fields', () => {
    const orderRef = { $ref: '#/components/schemas/Order' };
    const sampleRef = { $ref: '#/components/schemas/Sample' };
    const order: Oas3Schema = {
      type: 'object',
      properties: {
        id: { type: 'integer', description: 'Order number' },
        drink: { type: 'string', enum: ['latte', 'espresso'] },
        items: { type: 'array', items: orderRef },
      },
    };
    const sample: Oas3Schema = {
      type: 'object',
      properties: {
        id: { type: 'number', description: 'ID', example: 0 },
        items: { type: 'array', description: 'Items in this order', items: sampleRef },
        testOnly: { type: 'string' },
      },
    };
    const targets = new WeakMap<OasRef, object>([
      [orderRef, order],
      [sampleRef, sample],
    ]);
    const base = orders({
      'application/json': { schema: orderRef },
      'application/xml': { schema: orderRef },
    });
    const docs = orders({
      'application/json': { schema: sampleRef },
      'application/xml': { schema: { properties: { drink: { description: 'Drink ordered' } } } },
    });

    mergeDescriptions(base, docs, targets);

    expect(order.properties).toEqual({
      id: { type: 'integer', description: 'Order number', example: 0 },
      drink: { type: 'string', enum: ['latte', 'espresso'], description: 'Drink ordered' },
      items: { type: 'array', description: 'Items in this order', items: orderRef },
    });
  });

  it('combines examples across charsets but keeps a versioned media type separate', () => {
    const schema: Oas3Schema = { type: 'integer', minimum: 0 };
    const base = orders({
      'application/json; charset=utf-8': { schema, example: 0 },
      'application/json; charset=utf-16': { schema },
    });
    const versioned = { schema: { type: 'object' }, example: { count: 1 } } as const;
    const docs = orders({
      'application/json': { examples: { base: { value: 1 } } },
      'application/json; charset=utf-16': { example: 2 },
      'application/json;version=2': versioned,
    });

    const { paths } = mergeDescriptions(base, docs, new WeakMap());

    expect(paths).toEqual(
      orders({
        'application/json; charset=utf-8': {
          schema,
          examples: { base: { value: 1 }, 'base-2': { value: 0 } },
        },
        'application/json; charset=utf-16': { schema, example: 2 },
        'application/json;version=2': versioned,
      }).paths
    );
  });

  it('matches reordered media parameters and preserves case-sensitive profile values', () => {
    const schema: Oas3Schema = { type: 'integer' };
    const base = orders({
      'application/json; profile="Cafe;Orders"; version=2': { schema, example: 1 },
    });
    const docs = orders({
      'Application/JSON;VERSION=2; PROFILE="Cafe;Orders"': { example: 2 },
      'application/json;profile="cafe;orders";version=2': { example: 3 },
    });

    const { paths } = mergeDescriptions(base, docs, new WeakMap());

    expect(paths).toEqual(
      orders({
        'application/json; profile="Cafe;Orders"; version=2': { schema, example: 2 },
        'application/json;profile="cafe;orders";version=2': { example: 3 },
      }).paths
    );
  });

  it('applies inherited parameters only to covered methods and compares header names without case', () => {
    const base: Oas3Definition = {
      openapi: '3.0.3',
      paths: {
        '/orders': {
          get: {
            parameters: [
              { name: 'X-Store', in: 'header', schema: { type: 'integer' } },
              { name: 'x-store', in: 'query', schema: { type: 'string' } },
            ],
            responses: {},
          },
          post: { responses: {} },
        },
      },
    };
    const docs: Oas3Definition = {
      openapi: '3.0.3',
      paths: {
        '/orders': {
          parameters: [
            { name: 'x-store', in: 'header', description: 'Store number' },
            { name: 'limit', in: 'query', schema: { type: 'integer' } },
          ],
          get: { operationId: 'listOrders', responses: {} },
        },
      },
    };

    const { paths } = mergeDescriptions(base, docs, new WeakMap());

    expect(paths['/orders']).toEqual({
      get: {
        operationId: 'listOrders',
        parameters: [
          {
            name: 'X-Store',
            in: 'header',
            schema: { type: 'integer' },
            description: 'Store number',
          },
          { name: 'x-store', in: 'query', schema: { type: 'string' } },
          { name: 'limit', in: 'query', schema: { type: 'integer' } },
        ],
        responses: {},
      },
      post: { responses: {} },
    });
  });

  it('keeps public operations public when the base requires authentication', () => {
    const base: Oas3Definition = {
      openapi: '3.0.3',
      security: [{ apiKey: [] }],
      components: { securitySchemes: { apiKey: { type: 'apiKey', name: 'Key', in: 'header' } } },
      paths: { '/orders': { get: { responses: {} } } },
    };
    const docs: Oas3Definition = {
      openapi: '3.0.3',
      paths: {
        '/orders': { get: { responses: {} }, post: { responses: {} } },
        '/menu': { get: { responses: {} } },
      },
    };

    const merged = mergeDescriptions(base, docs, new WeakMap());

    expect(merged.security).toEqual(base.security);
    expect(merged.paths).toEqual({
      '/orders': { get: { responses: {} }, post: { responses: {}, security: [] } },
      '/menu': { get: { responses: {}, security: [] } },
    });
  });

  it('preserves the security requirements of an imported method and refuses a scheme conflict', () => {
    const base: Oas3Definition = {
      openapi: '3.2.0',
      security: [{ apiKey: [] }],
      components: { securitySchemes: { apiKey: { type: 'apiKey', name: 'Key', in: 'header' } } },
      paths: { '/orders': { get: { responses: {} } } },
    };
    const docs: Oas3Definition = {
      openapi: '3.2.0',
      security: [{ login: [] }],
      components: { securitySchemes: { login: { type: 'http', scheme: 'basic' } } },
      paths: {
        '/orders': {
          post: { responses: {}, security: [] },
          additionalOperations: { FIND: { responses: {} } },
        },
      },
    };

    const merged = mergeDescriptions(base, docs, new WeakMap());

    expect(merged.security).toEqual(base.security);
    expect(merged.paths['/orders']).toEqual({
      get: { responses: {} },
      post: { responses: {}, security: [] },
      additionalOperations: { FIND: { responses: {}, security: docs.security } },
    });
    expect(merged.components?.securitySchemes).toEqual({
      ...base.components?.securitySchemes,
      ...docs.components?.securitySchemes,
    });

    const conflicting: Oas3Definition = {
      ...base,
      components: { securitySchemes: { login: { type: 'http', scheme: 'bearer' } } },
    };
    expect(() => mergeDescriptions(conflicting, docs, new WeakMap())).toThrow(
      'different definitions'
    );
  });
});

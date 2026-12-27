import type { InputSchema } from '../../../../types.js';
import { resolveInputValuesToSchema } from '../../../flow-runner/index.js';

describe('resolveInputValuesToSchema', () => {
  it('should report the problems left after defaults, coercion and removal of extra values', () => {
    const schema = {
      type: 'object',
      required: ['search', 'customerName', 'limit'],
      properties: {
        search: { type: 'string', default: 'latte' },
        customerName: { type: 'string' },
        limit: { type: 'integer', maximum: 10 },
      },
    };
    const onInvalid = vi.fn();

    expect(
      resolveInputValuesToSchema({ limit: '20', extra: 'ignored' }, schema, onInvalid)
    ).toEqual({
      search: 'latte',
      limit: 20,
    });
    expect(onInvalid).toHaveBeenCalledWith([
      "inputs must have required property 'customerName'",
      'inputs/limit must be <= 10',
    ]);
  });

  it('should validate mapped input formats without enabling format comparison keywords', () => {
    const schema = {
      type: 'object',
      properties: {
        startDate: { type: 'string', format: 'date', formatMinimum: '2026-01-01' },
        limit: { type: 'integer', format: 'int32' },
      },
    };
    const onInvalid = vi.fn();
    const inputs = { startDate: '2025-12-31', limit: '3000000000' };

    const mappedInputs = resolveInputValuesToSchema(inputs, schema, onInvalid);

    expect(mappedInputs).toEqual({ startDate: '2025-12-31', limit: 3000000000 });
    expect(onInvalid).toHaveBeenCalledWith(['inputs/limit must match format "int32"']);
  });

  it('should accept a decimal input that is a multiple of a decimal multipleOf', () => {
    const schema = {
      type: 'object',
      properties: { percent: { type: 'number', multipleOf: 0.1 } },
    };
    const onInvalid = vi.fn();

    resolveInputValuesToSchema({ percent: 98.8 }, schema, onInvalid);
    expect(onInvalid).not.toHaveBeenCalled();

    resolveInputValuesToSchema({ percent: 98.85 }, schema, onInvalid);
    expect(onInvalid).toHaveBeenCalledWith(['inputs/percent must be multiple of 0.1']);
  });

  it('should return empty object if values is empty', () => {
    const schema = {
      type: 'object',
      properties: {
        key: {
          type: 'string',
        },
      },
    };

    expect(resolveInputValuesToSchema({}, schema)).toEqual({});
  });

  it('should return empty object if schema is empty', () => {
    const values = {
      key: 'value',
    };

    expect(resolveInputValuesToSchema(values, {} as any)).toEqual({});
  });

  it('should return empty object if values and schema are empty', () => {
    expect(resolveInputValuesToSchema({}, {} as any)).toEqual({});
  });

  it('should return mapped object if values and schema are provided', () => {
    const values = {
      key: 'value',
      key2: 'value2',
    };
    const schema = {
      type: 'object',
      properties: {
        key: {
          type: 'string',
        },
        key2: {
          type: 'string',
        },
      },
    };

    expect(resolveInputValuesToSchema(values, schema)).toEqual({ key: 'value', key2: 'value2' });
  });

  it('should return only map values defined in the schema', () => {
    const values = {
      key: 'value',
      key2: 'value2',
    };
    const schema = {
      type: 'object',
      properties: {
        key: {
          type: 'string',
        },
      },
    };

    expect(resolveInputValuesToSchema(values, schema)).toEqual({ key: 'value' });
  });

  it('should return mapped nested values defined in the schema', () => {
    const values = {
      username: 'value',
      password: 'value2',
      info: {
        home: 'home',
        work: 'work',
        car: {
          type: 'heavy',
          brand: 'some',
          minSpeed: 0,
        },
      },
    };
    const schema = {
      type: 'object',
      properties: {
        username: {
          type: 'string',
        },
        password: {
          type: 'string',
        },
        info: {
          type: 'object',
          properties: {
            home: {
              type: 'string',
            },
            work: {
              type: 'string',
            },
            car: {
              type: 'object',
              properties: {
                type: {
                  type: 'string',
                },
                maxSpeed: {
                  type: 'number',
                },
              },
            },
          },
        },
      },
    };

    expect(resolveInputValuesToSchema(values, schema)).toEqual({
      username: 'value',
      password: 'value2',
      info: { home: 'home', work: 'work', car: { type: 'heavy' } },
    });
  });

  it.each(['allOf', 'anyOf', 'oneOf'])('should keep the values declared inside %s', (keyword) => {
    const schema = {
      type: 'object',
      [keyword]: [
        {
          type: 'object',
          required: ['customerName'],
          properties: { customerName: { type: 'string' } },
        },
        { type: 'object', required: ['quantity'], properties: { quantity: { type: 'integer' } } },
      ],
    };

    expect(resolveInputValuesToSchema({ quantity: 2, extra: 'ignored' }, schema)).toEqual({
      quantity: 2,
    });
  });

  it('should keep the values declared by conditional schemas', () => {
    const schema = {
      type: 'object',
      properties: { payment: { type: 'string' } },
      if: { properties: { payment: { const: 'card' } } },
      then: { properties: { cardNumber: { type: 'string' } } },
      else: { properties: { change: { type: 'number' } } },
      dependentSchemas: { cardNumber: { properties: { cardHolder: { type: 'string' } } } },
    };
    const inputs = { payment: 'card', cardNumber: '4242', cardHolder: 'Ann', extra: 'ignored' };

    expect(resolveInputValuesToSchema(inputs, schema)).toEqual({
      payment: 'card',
      cardNumber: '4242',
      cardHolder: 'Ann',
    });
  });

  it('should merge the properties that allOf schemas declare for the same nested value', () => {
    const itemSchema = {
      allOf: [
        { type: 'object', properties: { name: { type: 'string' } } },
        { type: 'object', properties: { quantity: { type: 'integer', default: 1 } } },
      ],
    };
    const schema = {
      type: 'object',
      allOf: [
        { type: 'object', properties: { customer: { properties: { name: { type: 'string' } } } } },
        { type: 'object', properties: { customer: { properties: { email: { type: 'string' } } } } },
        { type: 'object', properties: { items: { type: 'array', items: itemSchema } } },
      ],
    };
    const inputs = {
      customer: { name: 'Ann', email: 'ann@example.com', extra: 'ignored' },
      items: [{ name: 'latte', extra: 'ignored' }],
    };

    expect(resolveInputValuesToSchema(inputs, schema)).toEqual({
      customer: { name: 'Ann', email: 'ann@example.com' },
      items: [{ name: 'latte', quantity: 1 }],
    });
  });

  it('should keep the values declared by additionalProperties', () => {
    const schema = {
      type: 'object',
      properties: {
        labels: { type: 'object', minProperties: 1, additionalProperties: { type: 'string' } },
        sizes: {
          type: 'object',
          properties: { small: { type: 'integer' } },
          additionalProperties: { type: 'object', properties: { price: { type: 'integer' } } },
        },
        closed: { type: 'object', additionalProperties: false },
      },
    };
    const inputs = {
      labels: { milk: 'oat' },
      sizes: { small: 3, large: { price: 5, extra: 'ignored' } },
      closed: { extra: 'ignored' },
    };
    const onInvalid = vi.fn();

    expect(resolveInputValuesToSchema(inputs, schema, onInvalid)).toEqual({
      labels: { milk: 'oat' },
      sizes: { small: 3, large: { price: 5 } },
      closed: {},
    });
    expect(onInvalid).not.toHaveBeenCalled();
  });

  it('should keep the values declared by patternProperties and prefixItems', () => {
    const schema = {
      type: 'object',
      properties: {
        order: {
          type: 'array',
          prefixItems: [{ type: 'object', properties: { drink: { type: 'string' } } }],
          items: { type: 'object', properties: { extraShots: { type: 'integer' } } },
        },
      },
      patternProperties: { '^x-': { type: 'string' } },
    };
    const inputs = {
      order: [
        { drink: 'latte', extraShots: 1 },
        { drink: 'latte', extraShots: 1 },
      ],
      'x-table': '7',
      extra: 'ignored',
    };

    expect(resolveInputValuesToSchema(inputs, schema)).toEqual({
      order: [{ drink: 'latte' }, { extraShots: 1 }],
      'x-table': '7',
    });
  });

  it('should keep the values of a schema that contains itself in allOf', () => {
    const schema: InputSchema = {
      type: 'object',
      properties: { name: { type: 'string' } },
    };
    schema.allOf = [schema, { type: 'object', properties: { child: schema } }];
    const inputs = { name: 'a', extra: 'ignored', child: { name: 'b', extra: 'ignored' } };

    expect(resolveInputValuesToSchema(inputs, schema)).toEqual({ name: 'a', child: { name: 'b' } });
  });
});

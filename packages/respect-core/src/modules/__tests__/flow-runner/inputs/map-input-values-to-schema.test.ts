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
    expect(onInvalid).toHaveBeenCalledWith(
      "inputs must have required property 'customerName', inputs/limit must be <= 10"
    );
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
    expect(onInvalid).toHaveBeenCalledWith('inputs/limit must match format "int32"');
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
    expect(onInvalid).toHaveBeenCalledWith('inputs/percent must be multiple of 0.1');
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
});

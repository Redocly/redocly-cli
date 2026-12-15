import { SchemaValidator } from '../schema-validator.js';

const idPattern = '^pay_[0-9a-f]{12}$';

const paymentSchema = {
  oneOf: [
    {
      type: 'object',
      properties: {
        method: { type: 'string', enum: ['CARD'] },
        id: { type: 'string', pattern: idPattern },
        cardNumber: { type: 'string' },
        expiryMonth: { type: 'integer' },
      },
      required: ['method', 'cardNumber', 'expiryMonth'],
    },
    {
      type: 'object',
      properties: {
        method: { type: 'string', enum: ['BANK_TRANSFER'] },
        id: { type: 'string', pattern: idPattern },
        iban: { type: 'string' },
        reference: { type: ['string', 'null'] },
      },
      required: ['method', 'iban'],
    },
  ],
  discriminator: {
    propertyName: 'method',
    mapping: {
      CARD: './CardPayment.yaml',
      BANK_TRANSFER: './BankTransferPayment.yaml',
    },
  },
};

const validBankTransferPayment = {
  method: 'BANK_TRANSFER',
  id: 'pay_0123456789ab',
  iban: 'DE89370400440532013000',
  reference: null,
};

describe('SchemaValidator discriminated oneOf', () => {
  const validator = new SchemaValidator('2020');

  it('reports no errors for a response that matches its discriminated branch', () => {
    const result = validator.validate(paymentSchema, validBankTransferPayment, 'response');

    expect(result).toEqual({ valid: true, errors: [] });
  });

  it('reports only the selected branch errors instead of noise from every oneOf branch', () => {
    const paymentWithInvalidId = { ...validBankTransferPayment, id: 'PAY-123' };

    const result = validator.validate(paymentSchema, paymentWithInvalidId, 'response');

    expect(result.valid).toBe(false);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]).toMatchObject({ keyword: 'pattern', instancePath: '/id' });
  });

  it('reports a single error when the discriminator value matches no branch', () => {
    const paymentWithUnknownMethod = { ...validBankTransferPayment, method: 'CHECK' };

    const result = validator.validate(paymentSchema, paymentWithUnknownMethod, 'response');

    expect(result.valid).toBe(false);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]).toMatchObject({ keyword: 'discriminator', instancePath: '' });
  });

  it('falls back to validating without discriminator support when Ajv cannot compile it', () => {
    const looseDiscriminatorSchema = {
      oneOf: [
        {
          type: 'object',
          properties: { method: { type: 'string' }, cardNumber: { type: 'string' } },
          required: ['method', 'cardNumber'],
        },
        {
          type: 'object',
          properties: { method: { type: 'string' }, iban: { type: 'string' } },
          required: ['method', 'iban'],
        },
      ],
      discriminator: { propertyName: 'method' },
    };

    const result = validator.validate(
      looseDiscriminatorSchema,
      { method: 'BANK_TRANSFER', iban: 'DE89370400440532013000' },
      'response'
    );

    expect(result).toEqual({ valid: true, errors: [] });
  });

  it('keeps discriminator support next to a discriminator without oneOf', () => {
    // The parent schema of the `allOf` form of a discriminator.
    const refundBase = {
      type: 'object',
      discriminator: { propertyName: 'method' },
      properties: { method: { type: 'string' } },
    };
    const orderSchema = {
      type: 'object',
      properties: { payment: paymentSchema, refund: { allOf: [refundBase] } },
    };
    const paymentWithInvalidId = { ...validBankTransferPayment, id: 'PAY-123' };

    const result = validator.validate(orderSchema, { payment: paymentWithInvalidId }, 'response');

    expect(result.valid).toBe(false);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]).toMatchObject({ keyword: 'pattern', instancePath: '/payment/id' });
  });
});

describe('SchemaValidator readOnly and writeOnly through allOf', () => {
  const validator = new SchemaValidator('2020');
  const schema = {
    type: 'object',
    required: ['id', 'name'],
    properties: {
      id: { allOf: [{ type: 'string' }, { readOnly: true }] },
      name: { type: 'string' },
    },
  };

  it('does not require a readOnly property in a request', () => {
    expect(validator.validate(schema, { name: 'Dune' }, 'request').errors).toEqual([]);
  });

  it('still requires the property in a response', () => {
    expect(validator.validate(schema, { name: 'Dune' }, 'response').valid).toBe(false);
  });
});

describe('SchemaValidator decimal multipleOf', () => {
  const validator = new SchemaValidator('2020');
  const schema = { type: 'object', properties: { percent: { type: 'number', multipleOf: 0.1 } } };

  it('accepts a decimal value that is a multiple of a decimal multipleOf', () => {
    expect(validator.validate(schema, { percent: 98.8 }, 'response').errors).toEqual([]);
  });

  it('still reports a decimal value that is not a multiple', () => {
    expect(validator.validate(schema, { percent: 98.85 }, 'response').valid).toBe(false);
  });
});

describe('SchemaValidator recursive schema', () => {
  const validator = new SchemaValidator('2020');
  const menu = { name: 'Menu', sections: [{ name: 'Drinks', sections: [{ name: 42 }] }] };
  // The schema path starts at the recursive schema, with and without a target.
  const wrongNameAtThirdLevel = {
    valid: false,
    errors: [
      {
        keyword: 'type',
        instancePath: '/sections/0/sections/0/name',
        schemaPath: '#/properties/name/type',
      },
    ],
  };

  it.each([undefined, 'request', 'response'] as const)(
    'reports a wrong value at the third level, target: %s',
    (target) => {
      // A dereferenced `$ref` is a copy of its target, so the copy shares `properties` with the target.
      const properties: Record<string, unknown> = { name: { type: 'string' } };
      const menuSection = { type: 'object', required: ['name'], properties };
      properties.sections = { type: 'array', items: { ...menuSection } };

      expect(validator.validate(menuSection, menu, target)).toMatchObject(wrongNameAtThirdLevel);
    }
  );

  it('does not require a readOnly recursive property in a request at any level', () => {
    const properties: Record<string, unknown> = { name: { type: 'string' } };
    const menuSection = { type: 'object', required: ['name', 'parent'], properties };
    properties.parent = { ...menuSection, readOnly: true };
    properties.sections = { type: 'array', items: { ...menuSection } };

    expect(validator.validate(menuSection, menu, 'request')).toMatchObject(wrongNameAtThirdLevel);
  });
});

describe('SchemaValidator discriminator with many values', () => {
  const validator = new SchemaValidator('2020');
  const methods = Array.from({ length: 150 }, (_, index) => `method-${index}`);
  const createInstrument = (properties: Record<string, unknown>) => ({
    discriminator: { propertyName: 'method' },
    anyOf: [
      {
        type: 'object',
        required: ['method'],
        properties: { method: { type: 'string', enum: methods }, ...properties },
      },
    ],
  });

  // Ajv writes the code of an inlined variant once per value, which makes the validation function
  // of the schemas below too large to run.
  it('validates a value against nested discriminators', () => {
    const instrument = createInstrument({ backup: createInstrument({ id: { type: 'string' } }) });

    const result = validator.validate(
      instrument,
      { method: 'method-7', backup: { method: 'method-3', id: 42 } },
      'response'
    );

    expect(result).toMatchObject({
      valid: false,
      errors: [{ keyword: 'type', instancePath: '/backup/id' }],
    });
  });

  it('validates a value against a variant with many properties', () => {
    const instrument = createInstrument(
      Object.fromEntries(
        Array.from({ length: 600 }, (_, index) => [`detail-${index}`, { type: 'string' }])
      )
    );

    const result = validator.validate(
      instrument,
      { method: 'method-3', 'detail-7': 42 },
      'response'
    );

    expect(result).toMatchObject({
      valid: false,
      errors: [{ keyword: 'type', instancePath: '/detail-7' }],
    });
  });
});

describe('SchemaValidator formats', () => {
  const validator = new SchemaValidator('2020');

  it('ignores `formatMinimum`, which is not a JSON Schema keyword', () => {
    const schema = { type: 'string', format: 'date', formatMinimum: '2026-01-01' };

    expect(validator.validate(schema, '2025-12-31').errors).toEqual([]);
    expect(validator.validate(schema, 'yesterday').errors).toMatchObject([{ keyword: 'format' }]);
  });

  it('accepts a URL on a local host as a `url`', () => {
    const schema = { type: 'string', format: 'url' };

    expect(validator.validate(schema, 'http://localhost:4000/menu').errors).toEqual([]);
    expect(validator.validate(schema, '/menu').errors).toMatchObject([{ keyword: 'format' }]);
  });

  it('skips an unknown format without printing a warning', () => {
    const warn = vi.spyOn(console, 'warn');

    const result = validator.validate({ type: 'string', format: 'ulid' }, 'not checked');

    expect(result).toEqual({ valid: true, errors: [] });
    expect(warn).not.toHaveBeenCalled();
  });
});

describe('SchemaValidator schema with a mistake', () => {
  const validator = new SchemaValidator('2020');

  it('reports a schema that Ajv cannot compile', () => {
    expect(validator.validate({ type: 'strnig' }, 'Latte')).toEqual({
      valid: false,
      errors: [
        { message: 'Schema compilation failed: type must be JSONType or JSONType[]: strnig' },
      ],
    });
  });

  it('checks the value when the mistake is in a keyword that Ajv does not use', () => {
    // `examples` of a Schema Object is a list, not the map of the Media Type Object.
    const schema = { type: 'string', examples: { latte: { value: 'Latte' } } };

    expect(validator.validate(schema, 42).errors).toMatchObject([{ keyword: 'type' }]);
  });
});

describe('SchemaValidator values that JSON Schema leaves open', () => {
  const validator = new SchemaValidator('2020');

  it('accepts a property that the schema does not describe', () => {
    const schema = { type: 'object', properties: { name: { type: 'string' } } };

    expect(validator.validate(schema, { name: 'Latte', price: 4 }).errors).toEqual([]);
  });

  it('reports a number that is too large for JavaScript', () => {
    const schema = { type: 'object', properties: { price: { type: 'number' } } };

    expect(validator.validate(schema, JSON.parse('{ "price": 1e999 }')).errors).toMatchObject([
      { keyword: 'type', instancePath: '/price' },
    ]);
  });
});

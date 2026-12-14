import { createAjv } from '@redocly/openapi-core';

import { cleanColors } from '../../utils/clean-colors.js';
import { printErrors } from '../ajv-errors.js';

// The options of the response body check.
const ajv = createAjv('2020', { verbose: true, defaultUnevaluatedProperties: false });

function printSchemaErrors(schema: object, data: unknown) {
  const validate = ajv.compile(schema);
  validate(data);
  return cleanColors(printErrors(data, validate.errors ?? []));
}

describe('printErrors', () => {
  it('should mark a failing value and print the lines around it', () => {
    const menuItemList = {
      type: 'object',
      properties: {
        object: { type: 'string' },
        items: {
          type: 'array',
          items: {
            type: 'object',
            properties: { name: { type: 'string' }, price: { type: 'integer', minimum: 0 } },
          },
        },
      },
    };

    expect(
      printSchemaErrors(menuItemList, {
        object: 'list',
        items: [
          { name: 'Espresso', price: 3 },
          { name: 'Tiramisu', price: 'seven' },
          { name: 'Cappuccino', price: 4 },
        ],
      })
    ).toMatchInlineSnapshot(`
      "
      TYPE must be integer

         8 |     {
         9 |       "name": "Tiramisu",
      > 10 |       "price": "seven"
           |                ^^^^^^^ 👈🏽  type must be integer
        11 |     },
        12 |     {
        13 |       "name": "Cappuccino",
      "
    `);
  });

  it('should print the allowed values of enum and const', () => {
    const order = {
      type: 'object',
      properties: {
        object: { type: 'string', const: 'order' },
        status: { type: 'string', enum: ['placed', 'preparing', 'completed', 'canceled'] },
      },
    };

    expect(printSchemaErrors(order, { object: 'menuItem', status: 'cancelled' }))
      .toMatchInlineSnapshot(`
        "
        CONST must be equal to constant: "order".

          1 | {
        > 2 |   "object": "menuItem",
            |             ^^^^^^^^^^ 👈🏽  const must be equal to constant
          3 |   "status": "cancelled"
          4 | }

        ENUM must be equal to one of the allowed values: "placed", "preparing", "completed", "canceled".

          1 | {
          2 |   "object": "menuItem",
        > 3 |   "status": "cancelled"
            |             ^^^^^^^^^^^ 👈🏽  enum must be equal to one of the allowed values
          4 | }
        "
      `);
  });

  it('should print the messages of one value over one frame', () => {
    const menuItem = {
      type: 'object',
      properties: { id: { type: 'string', pattern: '^prd_[0-9a-z]{26}$', minLength: 30 } },
    };

    expect(printSchemaErrors(menuItem, { id: 'espresso' })).toMatchInlineSnapshot(`
      "
      MINLENGTH must NOT have fewer than 30 characters
      PATTERN must match pattern "^prd_[0-9a-z]{26}$"

        1 | {
      > 2 |   "id": "espresso"
          |         ^^^^^^^^^^ 👈🏽
        3 | }
      "
    `);
  });

  it('should print a message once when several branches report it', () => {
    const baseItem = { type: 'object', properties: { name: { type: 'string' } } };
    const menuItem = {
      oneOf: [
        { ...baseItem, required: ['name', 'volume'] },
        { ...baseItem, required: ['name', 'calories'] },
      ],
    };

    expect(printSchemaErrors(menuItem, {})).toMatchInlineSnapshot(`
      "
      REQUIRED must have required property 'name'
      REQUIRED must have required property 'volume'
      REQUIRED must have required property 'calories'
      ONEOF must match exactly one schema in oneOf

      > 1 | {}
          | ^^ 👈🏽
      "
    `);
  });

  it('should mark an object or an array that takes several lines at its opening bracket', () => {
    const order = {
      type: 'object',
      required: ['id'],
      properties: {
        id: { type: 'string' },
        items: { type: 'array', maxItems: 1, items: { type: 'string' } },
      },
    };

    expect(printSchemaErrors(order, { items: ['prd_espresso', 'prd_tiramisu', 'prd_latte'] }))
      .toMatchInlineSnapshot(`
        "
        REQUIRED must have required property 'id'

        > 1 | {
            | ^ 👈🏽  required must have required property 'id'
          2 |   "items": [
          3 |     "prd_espresso",
          4 |     "prd_tiramisu",

        MAXITEMS must NOT have more than 1 items

          1 | {
        > 2 |   "items": [
            |            ^ 👈🏽  maxItems must NOT have more than 1 items
          3 |     "prd_espresso",
          4 |     "prd_tiramisu",
          5 |     "prd_latte"
        "
      `);
  });

  it('should mark the name of an unevaluated property', () => {
    const menuItemList = {
      type: 'object',
      properties: {
        page: { type: 'object', properties: { limit: { type: 'integer' } } },
      },
    };

    expect(printSchemaErrors(menuItemList, { page: { limit: 10, total: 2 } }))
      .toMatchInlineSnapshot(`
      "
      UNEVALUATEDPROPERTIES must NOT have unevaluated properties: "total".

        2 |   "page": {
        3 |     "limit": 10,
      > 4 |     "total": 2
          |     ^^^^^^^ 👈🏽  unevaluatedProperties must NOT have unevaluated properties
        5 |   }
        6 | }
      "
    `);
  });

  it('should mark the name of an additional property', () => {
    const page = {
      type: 'object',
      additionalProperties: false,
      properties: { limit: { type: 'integer' } },
    };

    expect(printSchemaErrors(page, { limit: 10, total: 2 })).toMatchInlineSnapshot(`
      "
      ADDITIONALPROPERTIES must NOT have additional properties: "total".

        1 | {
        2 |   "limit": 10,
      > 3 |   "total": 2
          |   ^^^^^^^ 👈🏽  additionalProperties must NOT have additional properties
        4 | }
      "
    `);
  });

  it('should mark a property name that fails propertyNames', () => {
    const prices = {
      type: 'object',
      propertyNames: { pattern: '^[a-z]+$' },
      additionalProperties: { type: 'integer' },
    };

    expect(printSchemaErrors(prices, { espresso: 3, 'Flat White': 4 })).toMatchInlineSnapshot(`
      "
      PATTERN must match pattern "^[a-z]+$": "Flat White".
      PROPERTYNAMES property name must be valid: "Flat White".

        1 | {
        2 |   "espresso": 3,
      > 3 |   "Flat White": 4
          |   ^^^^^^^^^^^^ 👈🏽
        4 | }
      "
    `);
  });

  it('should find a property with a slash or a tilde in its name', () => {
    const headers = {
      type: 'object',
      properties: { 'application/json': { type: 'integer' }, '~version': { type: 'integer' } },
    };

    expect(printSchemaErrors(headers, { 'application/json': 'one', '~version': 'two' }))
      .toMatchInlineSnapshot(`
      "
      TYPE must be integer

        1 | {
      > 2 |   "application/json": "one",
          |                       ^^^^^ 👈🏽  type must be integer
        3 |   "~version": "two"
        4 | }

      TYPE must be integer

        1 | {
        2 |   "application/json": "one",
      > 3 |   "~version": "two"
          |               ^^^^^ 👈🏽  type must be integer
        4 | }
      "
    `);
  });

  it('should print a body that is not an object in one line', () => {
    expect(printSchemaErrors({ type: 'string', format: 'date-time' }, 'A classic Italian tiramisu'))
      .toMatchInlineSnapshot(`
      "
      FORMAT must match format "date-time"

      > 1 | "A classic Italian tiramisu"
          | ^^^^^^^^^^^^^^^^^^^^^^^^^^^^ 👈🏽  format must match format "date-time"
      "
    `);
  });

  it('should print only the message of an error that points outside of the data', () => {
    expect(
      cleanColors(
        printErrors({ name: 'Espresso' }, [
          {
            instancePath: '/photo',
            schemaPath: '#/properties/photo/type',
            keyword: 'type',
            params: { type: 'string' },
            message: 'must be string',
          },
        ])
      )
    ).toMatchInlineSnapshot(`
      "
      TYPE must be string
      "
    `);
  });
});

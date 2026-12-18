import { logger } from '@redocly/openapi-core';

import type { StepCallContext, TestContext } from '../../../../types.js';
import { cleanColors } from '../../../../utils/clean-colors.js';
import { DEFAULT_SEVERITY_CONFIGURATION } from '../../../checks/severity.js';
import { CHECKS, checkSchema, statusCodeDiff } from '../../../flow-runner/index.js';

describe('checkSchema', () => {
  const stepCallCtx = {
    $request: {
      header: {},
      path: '/breeds',
      url: 'https://catfact.ninja/',
      method: 'get',
      queryParams: {},
      pathParams: {},
      headerParams: {},
    },
    $response: {
      body: {
        current_page: 1,
        data: [
          {
            breed: 'Abyssinian',
            country: 'Ethiopia',
            origin: 'Natural/Standard',
            coat: 'Short',
            pattern: 'Ticked',
          },
          {
            breed: 'Asian',
            country: 'developed in the United Kingdom (founding stock from Asia)',
            origin: '',
            coat: 'Short',
            pattern: 'Evenly solid',
          },
        ],
        first_page_url: 'https://catfact.ninja/breeds?page=1',
        from: 1,
        last_page: 4,
        last_page_url: 'https://catfact.ninja/breeds?page=4',
        links: [
          {
            url: null,
            label: 'Previous',
            active: false,
          },
          {
            url: 'https://catfact.ninja/breeds?page=1',
            label: '1',
            active: true,
          },
        ],
        next_page_url: 'https://catfact.ninja/breeds?page=2',
        path: 'https://catfact.ninja/breeds',
        per_page: 25,
        prev_page_url: null,
        to: 25,
        total: 98,
      },
      statusCode: 200,
      header: { 'content-type': 'application/json' },
      contentType: 'application/json',
    },
    $outputs: {},
  } as unknown as StepCallContext;

  const descriptionOperation = {
    tags: ['Breeds'],
    summary: 'Get a list of breeds',
    description: 'Returns a a list of breeds',
    operationId: 'getBreeds',
    parameters: [
      {
        name: 'limit',
        in: 'query',
        description: 'limit the amount of results returned',
        required: false,
        schema: {
          type: 'integer',
          format: 'int64',
        },
      },
    ],
    responses: {
      '200': {
        description: 'successful operation',
        content: {
          'application/json': {
            schema: {
              type: 'array',
              items: {
                title: 'Breed model',
                description: 'Breed',
                properties: {
                  breed: {
                    title: 'Breed',
                    description: 'Breed',
                    type: 'string',
                    format: 'string',
                  },
                  country: {
                    title: 'Country',
                    description: 'Country',
                    type: 'string',
                    format: 'string',
                  },
                  origin: {
                    title: 'Origin',
                    description: 'Origin',
                    type: 'string',
                    format: 'string',
                  },
                  coat: {
                    title: 'Coat',
                    description: 'Coat',
                    type: 'string',
                    format: 'string',
                  },
                  pattern: {
                    title: 'Pattern',
                    description: 'Pattern',
                    type: 'string',
                    format: 'string',
                  },
                },
                type: 'object',
              },
            },
          },
        },
      },
    },
    path: '/breeds',
    method: 'get',
    descriptionName: 'cats',
  };

  const ctx = {
    severity: DEFAULT_SEVERITY_CONFIGURATION,
    options: {
      logger,
    },
    $sourceDescriptions: { cats: { openapi: '3.1.0' } },
    secretsSet: new Set<string>(),
  } as unknown as TestContext;

  it('should check expectation from test case description', () => {
    const result = checkSchema({
      stepCallCtx,
      descriptionOperation,
      ctx,
      ajvContext: { apiContext: 'response' },
    });
    expect(result).toEqual([
      {
        condition: '$statusCode in [200]',
        message: expect.stringContaining(
          'List of valid response codes are inferred from description'
        ),
        name: CHECKS.STATUS_CODE_CHECK,
        passed: true,
        severity: 'error',
      },
      {
        message: 'Content type "application/json" is described in the schema.',
        name: CHECKS.CONTENT_TYPE_CHECK,
        passed: true,
        severity: 'error',
      },
      {
        message: expect.stringMatching(/TYPE[\s\S]*must be array/i),
        name: CHECKS.SCHEMA_CHECK,
        passed: false,
        severity: 'error',
      },
    ]);
  });

  it('should check status code and schema from description', () => {
    const result = checkSchema({
      stepCallCtx,
      descriptionOperation,
      ctx,
    });

    expect(result).toEqual([
      {
        condition: '$statusCode in [200]',
        message: expect.stringContaining('200'),
        name: CHECKS.STATUS_CODE_CHECK,
        passed: true,
        severity: 'error',
      },
      {
        message: 'Content type "application/json" is described in the schema.',
        name: CHECKS.CONTENT_TYPE_CHECK,
        passed: true,
        severity: 'error',
      },
      {
        message: expect.stringMatching(/TYPE[\s\S]*must be array/i),
        name: CHECKS.SCHEMA_CHECK,
        passed: false,
        severity: 'error',
      },
    ]);
  });

  it('should check ajv errors', () => {
    const result = checkSchema({
      stepCallCtx: {
        $request: {
          header: {},
          path: '/breeds',
          url: 'https://catfact.ninja/',
          method: 'get',
          queryParams: {},
          pathParams: {},
          headerParams: {},
        },
        $response: {
          body: [
            {
              breed: 'Abyssinian',
              country: 'Ethiopia',
              origin: 'Natural/Standard',
              coat: 'Short',
              pattern: 'Ticked',
            },
            {
              breed: 'Asian',
              country: 'developed in the United Kingdom (founding stock from Asia)',
              origin: '',
              coat: 'Short',
              pattern: 'Evenly solid',
            },
          ],
          statusCode: 200,
          header: new Headers({ 'content-type': 'application/json' }),
          contentType: 'application/json',
        },
        $outputs: {},
      } as unknown as StepCallContext,
      descriptionOperation,
      ctx,
    });

    expect(result).toEqual([
      {
        condition: '$statusCode in [200]',
        message: expect.stringContaining('200'),
        name: CHECKS.STATUS_CODE_CHECK,
        passed: true,
        severity: 'error',
      },
      {
        message: 'Content type "application/json" is described in the schema.',
        name: CHECKS.CONTENT_TYPE_CHECK,
        passed: true,
        severity: 'error',
      },
      {
        message: '',
        name: CHECKS.SCHEMA_CHECK,
        passed: true,
        severity: 'error',
      },
    ]);
  });

  function checkResponseSchema(schema: unknown, body: unknown) {
    const result = checkSchema({
      stepCallCtx: {
        $response: {
          body,
          statusCode: 200,
          header: { 'content-type': 'application/json' },
          contentType: 'application/json',
        },
      } as unknown as StepCallContext,
      descriptionOperation: {
        descriptionName: 'cats',
        responses: {
          '200': {
            description: 'Successful operation.',
            content: { 'application/json': { schema } },
          },
        },
      },
      ctx,
    });

    return result.find(({ name }) => name === CHECKS.SCHEMA_CHECK);
  }

  it('should mask a long secret in the code frame before its line is cut', () => {
    const token = `eyJhbGciOiJIUzI1NiJ9.${'a'.repeat(200)}`;
    const result = checkSchema({
      stepCallCtx: {
        $response: {
          body: { token, status: 401 },
          statusCode: 200,
          header: { 'content-type': 'application/json' },
          contentType: 'application/json',
        },
      } as unknown as StepCallContext,
      descriptionOperation: {
        descriptionName: 'cats',
        responses: {
          '200': {
            description: 'Successful operation.',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: { token: { type: 'string' }, status: { type: 'string' } },
                },
              },
            },
          },
        },
      },
      ctx: { ...ctx, secretsSet: new Set([token]) },
    });

    const schemaCheck = result.find(({ name }) => name === CHECKS.SCHEMA_CHECK);
    expect(cleanColors(schemaCheck?.message ?? '')).toMatchInlineSnapshot(`
      "
      TYPE must be string

      1 | {
      2 |   "token": "********",
      3 |   "status": 401
        |             ^^^
      4 | }
      "
    `);
  });

  it('should check a response against the content key with the same parameters', () => {
    const result = checkSchema({
      stepCallCtx: {
        $response: {
          body: { status: 401 },
          statusCode: 200,
          header: { 'content-type': 'application/json; charset=utf-8' },
          contentType: 'application/json',
        },
      } as unknown as StepCallContext,
      descriptionOperation: {
        descriptionName: 'cats',
        responses: {
          '200': {
            description: 'Successful operation.',
            content: {
              'application/json': {
                schema: { type: 'object', properties: { status: { type: 'string' } } },
              },
              'application/json; charset=UTF-8': {
                schema: { type: 'object', properties: { status: { type: 'integer' } } },
              },
            },
          },
        },
      },
      ctx,
    });

    expect(result.find(({ name }) => name === CHECKS.SCHEMA_CHECK)?.passed).toBe(true);
  });

  it('should check a response against a recursive schema', () => {
    // A dereferenced `$ref` is a copy of its target, so the copy shares `properties` with the target.
    const properties = {
      title: { type: 'string' },
      cause: {},
    };
    const problem = { type: 'object', required: ['title'], properties };
    properties.cause = { ...problem };

    const schemaCheck = checkResponseSchema(problem, {
      title: 'Invalid order',
      cause: { title: 'Invalid item', cause: { title: 404 } },
    });

    expect(schemaCheck?.passed).toBe(false);
    expect(cleanColors(schemaCheck?.message ?? '')).toMatchInlineSnapshot(`
      "
      TYPE must be string

      4 |   "title": "Invalid item",
      5 |   "cause": {
      6 |     "title": 404
        |              ^^^
      7 |   }
      8 | }
      "
    `);
  });

  it('should check a response against a recursive schema with a discriminator', () => {
    // The `MenuSection` variant holds the discriminator property in `allOf` and contains its copy.
    const menuSectionParts: unknown[] = [];
    const menuSection = { allOf: menuSectionParts };
    menuSectionParts.push({
      type: 'object',
      required: ['kind'],
      properties: {
        kind: { type: 'string', enum: ['section'] },
        entries: { type: 'array', items: { ...menuSection } },
      },
    });
    const menuEntry = {
      discriminator: { propertyName: 'kind' },
      oneOf: [
        { ...menuSection },
        {
          type: 'object',
          required: ['kind'],
          properties: { kind: { type: 'string', enum: ['item'] } },
        },
      ],
    };

    const schemaCheck = checkResponseSchema(menuEntry, {
      kind: 'section',
      entries: [{ kind: 'section', entries: [{ kind: 'section', entries: 'none' }] }],
    });

    expect(schemaCheck?.passed).toBe(false);
    expect(cleanColors(schemaCheck?.message ?? '')).toMatchInlineSnapshot(`
      "
      TYPE must be array

       7 |   {
       8 |     "kind": "section",
       9 |     "entries": "none"
         |                ^^^^^^
      10 |   }
      11 | ]
      "
    `);
  });

  it('should check a response against a schema with a recursive extension', () => {
    const menuItem: Record<string, unknown> = {
      type: 'object',
      properties: { name: { type: 'string' } },
    };
    menuItem['x-related'] = menuItem;

    const schemaCheck = checkResponseSchema(menuItem, { name: 42 });

    expect(schemaCheck?.passed).toBe(false);
    expect(cleanColors(schemaCheck?.message ?? '')).toMatchInlineSnapshot(`
      "
      TYPE must be string

      1 | {
      2 |   "name": 42
        |           ^^
      3 | }
      "
    `);
  });

  it('should check a response against nested discriminators with many values', () => {
    const methods = Array.from({ length: 150 }, (_, index) => `method-${index}`);
    const backupInstrument = {
      discriminator: { propertyName: 'method' },
      anyOf: [
        {
          type: 'object',
          required: ['method'],
          properties: { method: { type: 'string', enum: methods }, id: { type: 'string' } },
        },
      ],
    };
    const paymentInstrument = {
      discriminator: { propertyName: 'method' },
      anyOf: [
        {
          type: 'object',
          required: ['method'],
          properties: { method: { type: 'string', enum: methods }, backup: backupInstrument },
        },
      ],
    };

    const schemaCheck = checkResponseSchema(paymentInstrument, {
      method: 'method-7',
      backup: { method: 'method-3', id: 'instrument-1' },
    });

    expect(schemaCheck).toEqual({
      message: '',
      name: CHECKS.SCHEMA_CHECK,
      passed: true,
      severity: 'error',
    });
  });

  it('should not report an undeclared property of a discriminator variant under anyOf', () => {
    // Ajv reports an undeclared property under `anyOf` only when the schema is referenced,
    // so a variant with several values stays inlined there.
    const variants = [
      {
        type: 'object',
        required: ['category'],
        properties: {
          category: { type: 'string', enum: ['beverage', 'dessert'] },
          name: { type: 'string' },
        },
      },
    ];
    const menuItem = { discriminator: { propertyName: 'category' }, oneOf: variants };
    const order = {
      type: 'object',
      properties: {
        item: { ...menuItem },
        alternative: { anyOf: [{ ...menuItem }, { type: 'null' }] },
      },
    };

    const schemaCheck = checkResponseSchema(order, {
      item: { category: 'beverage', name: 'Espresso' },
      alternative: { category: 'dessert', name: 'Tiramisu', size: 'small' },
    });

    expect(schemaCheck?.passed).toBe(true);
  });

  it('should check a response against a schema with a discriminator and no oneOf', () => {
    // The parent schema of the `allOf` form of a discriminator.
    const menuBaseItem = {
      type: 'object',
      required: ['category', 'name'],
      discriminator: { propertyName: 'category' },
      properties: { category: { type: 'string' }, name: { type: 'string' } },
    };
    const beverage = {
      allOf: [menuBaseItem, { type: 'object', properties: { volume: { type: 'integer' } } }],
    };

    const schemaCheck = checkResponseSchema(beverage, {
      category: 'beverage',
      name: 'Espresso',
      volume: 'small',
    });

    expect(schemaCheck?.passed).toBe(false);
    expect(cleanColors(schemaCheck?.message ?? '')).toMatchInlineSnapshot(`
      "
      TYPE must be integer

      2 |   "category": "beverage",
      3 |   "name": "Espresso",
      4 |   "volume": "small"
        |             ^^^^^^^
      5 | }
      "
    `);
  });

  it('should report a schema that Ajv cannot compile', () => {
    const result = checkSchema({
      stepCallCtx: {
        $request: {
          header: {},
          path: '/breeds',
          url: 'https://catfact.ninja/',
          method: 'get',
          queryParams: {},
          pathParams: {},
          headerParams: {},
        },
        $response: {
          body: [
            {
              breed: 'Abyssinian',
              country: 'Ethiopia',
              origin: 'Natural/Standard',
              coat: 'Short',
              pattern: 'Ticked',
            },
            {
              breed: 'Asian',
              country: 'developed in the United Kingdom (founding stock from Asia)',
              origin: '',
              coat: 'Short',
              pattern: 'Evenly solid',
            },
          ],
          statusCode: 200,
          header: new Headers({ 'content-type': 'application/json' }),
          contentType: 'application/json',
        },
        $outputs: {},
      } as unknown as StepCallContext,
      descriptionOperation: {
        ...descriptionOperation,
        responses: {
          '200': {
            description: 'successful operation',
            content: { 'application/json': { schema: { type: 'array', minItems: 'one' } } },
          },
        },
      },
      ctx,
      ajvContext: { apiContext: 'response' },
    });

    expect(result).toEqual([
      {
        condition: '$statusCode in [200]',
        message: expect.stringContaining(
          'List of valid response codes are inferred from description'
        ),
        name: CHECKS.STATUS_CODE_CHECK,
        passed: true,
        severity: 'error',
      },
      {
        message: 'Content type "application/json" is described in the schema.',
        name: CHECKS.CONTENT_TYPE_CHECK,
        passed: true,
        severity: 'error',
      },
      {
        message: 'Ajv error: minItems value must be ["number"]',
        name: CHECKS.SCHEMA_CHECK,
        passed: false,
        severity: 'error',
      },
    ]);
  });

  describe('writeOnly handling via ajvContext', () => {
    const writeOnlyDescriptionOperation = {
      ...descriptionOperation,
      responses: {
        '200': {
          description: 'successful operation',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['id', 'password'],
                properties: {
                  id: { type: 'string' },
                  password: { type: 'string', writeOnly: true },
                },
              },
            },
          },
        },
      },
    };

    // response omits the writeOnly `password` property
    const stepCallCtxWithoutWriteOnly = {
      $request: {
        header: {},
        path: '/breeds',
        url: 'https://catfact.ninja/',
        method: 'get',
        queryParams: {},
        pathParams: {},
        headerParams: {},
      },
      $response: {
        body: { id: 'abc' },
        statusCode: 200,
        header: new Headers({ 'content-type': 'application/json' }),
        contentType: 'application/json',
      },
      $outputs: {},
    } as unknown as StepCallContext;

    it('skips writeOnly required property when ajvContext marks a response', () => {
      const result = checkSchema({
        stepCallCtx: stepCallCtxWithoutWriteOnly,
        descriptionOperation: writeOnlyDescriptionOperation,
        ctx,
        ajvContext: { apiContext: 'response' },
      });

      const schemaCheck = result.find((c) => c.name === CHECKS.SCHEMA_CHECK);
      expect(schemaCheck?.passed).toBe(true);
      expect(schemaCheck?.message).toBe('');
    });

    it('skips a required property that is writeOnly through allOf', () => {
      const responseSchema =
        writeOnlyDescriptionOperation.responses['200'].content['application/json'].schema;
      const writeOnlyThroughAllOfOperation = {
        ...descriptionOperation,
        responses: {
          '200': {
            description: 'successful operation',
            content: {
              'application/json': {
                schema: {
                  ...responseSchema,
                  properties: {
                    ...responseSchema.properties,
                    password: { allOf: [{ type: 'string' }, { writeOnly: true }] },
                  },
                },
              },
            },
          },
        },
      };

      const result = checkSchema({
        stepCallCtx: stepCallCtxWithoutWriteOnly,
        descriptionOperation: writeOnlyThroughAllOfOperation,
        ctx,
        ajvContext: { apiContext: 'response' },
      });

      const schemaCheck = result.find((c) => c.name === CHECKS.SCHEMA_CHECK);
      expect(schemaCheck?.passed).toBe(true);
      expect(schemaCheck?.message).toBe('');
    });

    it('enforces writeOnly required property when no ajvContext is provided', () => {
      const result = checkSchema({
        stepCallCtx: stepCallCtxWithoutWriteOnly,
        descriptionOperation: writeOnlyDescriptionOperation,
        ctx,
      });

      const schemaCheck = result.find((c) => c.name === CHECKS.SCHEMA_CHECK);
      expect(schemaCheck?.passed).toBe(false);
      expect(cleanColors(schemaCheck?.message ?? '')).toContain('password');
    });
  });

  describe('decimal multipleOf', () => {
    const multipleOfDescriptionOperation = {
      ...descriptionOperation,
      responses: {
        '200': {
          description: 'successful operation',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: { percent: { type: 'number', multipleOf: 0.1 } },
              },
            },
          },
        },
      },
    };

    const checkPercent = (percent: number) =>
      checkSchema({
        stepCallCtx: {
          ...stepCallCtx,
          $response: {
            body: { percent },
            statusCode: 200,
            header: new Headers({ 'content-type': 'application/json' }),
            contentType: 'application/json',
          },
        } as unknown as StepCallContext,
        descriptionOperation: multipleOfDescriptionOperation,
        ctx,
      }).find((c) => c.name === CHECKS.SCHEMA_CHECK);

    it('accepts a decimal value that is a multiple of a decimal multipleOf', () => {
      expect(checkPercent(98.8)?.passed).toBe(true);
    });

    it('still reports a decimal value that is not a multiple', () => {
      expect(checkPercent(98.85)?.passed).toBe(false);
    });
  });

  describe('response headers', () => {
    const headersDescriptionOperation = {
      ...descriptionOperation,
      responses: {
        '200': {
          description: 'successful operation',
          headers: {
            'X-Request-ID': { required: true, schema: { type: 'string' } },
            'X-Rate-Limit-Remaining': { required: false, schema: { type: 'integer' } },
            'X-Ids': { schema: { type: 'array', items: { type: 'integer' }, minItems: 2 } },
            'X-Point': { schema: { type: 'object' } },
            'X-Meta': { content: { 'application/json': { schema: { type: 'object' } } } },
            'X-Trace-ID': { schema: { type: 'string', format: 'uuid' } },
            'Content-Type': { required: true, schema: { type: 'string' } },
          },
          content: { 'application/json': { schema: { type: 'object' } } },
        },
        '404': {
          description: 'not found',
          content: { 'application/json': { schema: { type: 'object' } } },
        },
      },
    };

    const checkHeaders = (statusCode: number, header: Record<string, string>) =>
      checkSchema({
        stepCallCtx: {
          ...stepCallCtx,
          $response: {
            body: {},
            statusCode,
            header,
            contentType: 'application/json',
          },
        } as unknown as StepCallContext,
        descriptionOperation: headersDescriptionOperation,
        ctx,
      }).find((check) => check.name === CHECKS.RESPONSE_HEADER_CHECK);

    it('ignores a Content-Type entry in the response headers', () => {
      const check = checkHeaders(200, { 'x-request-id': 'abc' });
      expect(check?.passed).toBe(true);
      expect(check?.message).not.toContain('Content-Type');
    });

    it('adds no check when the response describes no required headers', () => {
      expect(checkHeaders(404, {})).toBeUndefined();
    });

    it('checks header values against their schema', () => {
      expect(
        checkHeaders(200, { 'x-request-id': 'abc', 'x-rate-limit-remaining': '10' })?.passed
      ).toBe(true);

      const check = checkHeaders(200, { 'x-request-id': 'abc', 'x-rate-limit-remaining': 'many' });
      expect(check?.passed).toBe(false);
      expect(check?.message).toContain('X-Rate-Limit-Remaining');
      expect(check?.message).toContain('must be integer');
    });

    it('checks header values against their format', () => {
      expect(
        checkHeaders(200, {
          'x-request-id': 'abc',
          'x-trace-id': '3f2504e0-4f89-41d3-9a0c-0305e82c3301',
        })?.passed
      ).toBe(true);

      const check = checkHeaders(200, { 'x-request-id': 'abc', 'x-trace-id': 'not-a-uuid' });
      expect(check?.passed).toBe(false);
      expect(check?.message).toContain('X-Trace-ID');
      expect(check?.message).toContain('must match format "uuid"');
    });

    it('splits an array header on commas', () => {
      expect(checkHeaders(200, { 'x-request-id': 'abc', 'x-ids': '1, 2,3' })?.passed).toBe(true);

      const check = checkHeaders(200, { 'x-request-id': 'abc', 'x-ids': '1,x' });
      expect(check?.passed).toBe(false);
      expect(check?.message).toContain('must be integer');
      expect(checkHeaders(200, { 'x-request-id': 'abc', 'x-ids': '1' })?.passed).toBe(false);
    });

    it('checks object and content headers for presence only', () => {
      const check = checkHeaders(200, {
        'x-request-id': 'abc',
        'x-point': 'x,1,y,2',
        'x-meta': 'not json',
      });
      expect(check?.passed).toBe(true);
      expect(check?.message).toContain('Response headers match the description: X-Request-ID.');
      expect(check?.message).toContain('with no value check: X-Point, X-Meta.');
    });
  });

  describe('format validation', () => {
    const formatDescriptionOperation = {
      ...descriptionOperation,
      responses: {
        '200': {
          description: 'successful operation',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  createdAt: { type: 'string', format: 'date-time' },
                  email: { type: 'string', format: 'email' },
                  count: { type: 'integer', format: 'int32' },
                  link: { type: 'string', format: 'url' },
                  phone: { type: 'string', format: 'phone' },
                  since: { type: 'string', format: 'date', formatMinimum: '2026-01-01' },
                },
              },
            },
          },
        },
      },
    };

    const checkBody = (body: Record<string, unknown>) =>
      checkSchema({
        stepCallCtx: {
          ...stepCallCtx,
          $response: {
            body,
            statusCode: 200,
            header: new Headers({ 'content-type': 'application/json' }),
            contentType: 'application/json',
          },
        } as unknown as StepCallContext,
        descriptionOperation: formatDescriptionOperation,
        ctx,
      }).find((check) => check.name === CHECKS.SCHEMA_CHECK);

    it('accepts values that match their format', () => {
      expect(
        checkBody({ createdAt: '2026-11-20T10:00:00Z', email: 'ada@example.com', count: 3 })?.passed
      ).toBe(true);
    });

    it('reports an int32 value out of range', () => {
      const check = checkBody({ count: 3000000000 });
      expect(check?.passed).toBe(false);
      expect(check?.message).toContain('int32');
    });

    it('accepts local URLs in the url format', () => {
      for (const link of [
        'http://localhost:3000/orders/1',
        'http://127.0.0.1:8080/x',
        'http://192.168.1.5/x',
        'http://orders-service:8080/x',
      ]) {
        expect(checkBody({ link })?.passed).toBe(true);
      }
      for (const link of ['not a url', 'localhost:3000', 'note: call me', 'c:\\temp\\file']) {
        expect(checkBody({ link })?.passed).toBe(false);
      }
    });

    it('ignores formats that ajv-formats does not know', () => {
      expect(checkBody({ phone: 'call me maybe' })?.passed).toBe(true);
    });

    it('ignores formatMinimum, which is not a JSON Schema keyword', () => {
      expect(checkBody({ since: '2025-01-01' })?.passed).toBe(true);
    });

    it('reports a value that does not match its format', () => {
      const check = checkBody({ email: 'not-an-email' });
      expect(check?.passed).toBe(false);
      expect(check?.message).toContain('email');
    });
  });

  describe('binary body', () => {
    const checkPhoto = (schema: Record<string, unknown>, octets: number[]) =>
      checkSchema({
        stepCallCtx: {
          $response: {
            body: new Uint8Array(octets).buffer,
            statusCode: 200,
            header: { 'content-type': 'image/png' },
            contentType: 'image/png',
          },
        } as unknown as StepCallContext,
        descriptionOperation: {
          descriptionName: 'cats',
          responses: {
            '200': {
              description: 'Menu item photo retrieved successfully.',
              content: { 'image/png': { schema } },
            },
          },
        },
        ctx,
      }).find(({ name }) => name === CHECKS.SCHEMA_CHECK);

    it('accepts a binary body described as a binary string', () => {
      // The PNG signature, which is not valid UTF-8.
      const check = checkPhoto({ type: 'string', format: 'binary' }, [0x89, 0x50, 0x4e, 0x47]);
      expect(check?.passed).toBe(true);
    });

    it('counts octets for maxLength and prints the size instead of the bytes', () => {
      // `€` is 3 octets, but 1 character in UTF-8.
      const check = checkPhoto(
        { type: 'string', format: 'binary', maxLength: 2 },
        [0xe2, 0x82, 0xac]
      );
      expect(check?.passed).toBe(false);
      expect(cleanColors(check?.message ?? '')).toMatchInlineSnapshot(`
        "
        MAXLENGTH must NOT have more than 2 characters

        1 | "[Binary: 3 bytes]"
          | ^^^^^^^^^^^^^^^^^^^
        "
      `);
    });
  });

  it('should return empty checks if no response available', () => {
    const stepCtx = {
      $request: {
        header: {},
        path: '/breeds',
        url: 'https://catfact.ninja/',
        method: 'get',
        queryParams: {},
        pathParams: {},
        headerParams: {},
      },
      $response: undefined,
      $outputs: {},
    } as unknown as StepCallContext;

    const result = checkSchema({
      stepCallCtx: stepCtx,
      descriptionOperation,
      ctx,
    });

    expect(result).toEqual([]);
  });

  it('should match content type against wildcard in description', () => {
    const wildcardDescriptionOperation = {
      ...descriptionOperation,
      responses: {
        '200': {
          description: 'successful operation',
          content: {
            'application/*': {
              schema: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    breed: { type: 'string' },
                  },
                },
              },
            },
          },
        },
      },
    };
    const result = checkSchema({
      stepCallCtx,
      descriptionOperation: wildcardDescriptionOperation,
      ctx,
    });

    const contentTypeCheck = result.find((c) => c.name === CHECKS.CONTENT_TYPE_CHECK);
    expect(contentTypeCheck?.passed).toBe(true);

    const schemaCheck = result.find((c) => c.name === CHECKS.SCHEMA_CHECK);
    expect(schemaCheck).toBeDefined();
  });

  it('should check content type from description', () => {
    const stepCallCtx = {
      $request: {
        header: {},
        path: '/breeds',
        url: 'https://catfact.ninja/',
        method: 'get',
        queryParams: {},
        pathParams: {},
        headerParams: {},
      },
      $response: {
        body: {
          current_page: 1,
          data: [
            {
              breed: 'Abyssinian',
              country: 'Ethiopia',
              origin: 'Natural/Standard',
              coat: 'Short',
              pattern: 'Ticked',
            },
            {
              breed: 'Asian',
              country: 'developed in the United Kingdom (founding stock from Asia)',
              origin: '',
              coat: 'Short',
              pattern: 'Evenly solid',
            },
          ],
          first_page_url: 'https://catfact.ninja/breeds?page=1',
          from: 1,
          last_page: 4,
          last_page_url: 'https://catfact.ninja/breeds?page=4',
          links: [
            {
              url: null,
              label: 'Previous',
              active: false,
            },
            {
              url: 'https://catfact.ninja/breeds?page=1',
              label: '1',
              active: true,
            },
          ],
          next_page_url: 'https://catfact.ninja/breeds?page=2',
          path: 'https://catfact.ninja/breeds',
          per_page: 25,
          prev_page_url: null,
          to: 25,
          total: 98,
        },
        statusCode: 200,
        header: { 'content-type': 'application/text' },
        contentType: 'application/text',
      },
      $outputs: {},
    } as unknown as StepCallContext;

    const result = checkSchema({
      stepCallCtx,
      descriptionOperation,
      ctx,
    });

    expect(result).toEqual([
      {
        condition: '$statusCode in [200]',
        message: expect.stringContaining('200'),
        name: CHECKS.STATUS_CODE_CHECK,
        passed: true,
        severity: 'error',
      },
      {
        message: expect.stringContaining('response is not described in the schema.'),
        name: CHECKS.CONTENT_TYPE_CHECK,
        passed: false,
        severity: 'error',
      },
    ]);
  });
});

describe('statusCodeDiff', () => {
  it('should return the correct diff', () => {
    expect(cleanColors(statusCodeDiff(200, [200, 201]))).toBe(
      'Expected value to be in the list:\n  200, 201\nReceived:\n  200'
    );
  });

  it('should return the correct diff when the actual value is not in the expected list', () => {
    expect(cleanColors(statusCodeDiff(202, [200, 201]))).toBe(
      'Expected value to be in the list:\n  200, 201\nReceived:\n  202'
    );
  });
});

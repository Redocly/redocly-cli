import { apiModel, operation, response } from '../../../__tests__/fixtures.js';
import type { NamedSchemaModel, SchemaModel } from '../../../intermediate-representation/index.js';
import { renderZodModule, schemaToZodExpression } from '../schemas.js';

function render(model: Parameters<typeof renderZodModule>[0]): string {
  return renderZodModule(model, { sdkModule: './client.js' });
}

/** The emitted ref to the PascalCase named schema `name`. */
function refTo(name: string): string {
  return `z.lazy((): z.ZodType<Sdk.${name}, any> => ${name}Schema as z.ZodType<any, any>)`;
}

/** Print a single expression by wrapping it in a throwaway const. */
function expr(schema: SchemaModel): string {
  return render(apiModel({ schemas: [{ name: 'X', schema }] }))
    .split('= ')[1]
    .replace(/;$/, '');
}

describe('schemaToZodExpression — scalars', () => {
  it('string → z.string()', () => {
    expect(expr({ kind: 'scalar', scalar: 'string' })).toBe('z.string()');
  });

  it('number → z.number()', () => {
    expect(expr({ kind: 'scalar', scalar: 'number' })).toBe('z.number()');
  });

  it('boolean → z.boolean()', () => {
    expect(expr({ kind: 'scalar', scalar: 'boolean' })).toBe('z.boolean()');
  });

  it('integer → z.number().int()', () => {
    expect(expr({ kind: 'scalar', scalar: 'integer' })).toBe('z.number().int()');
  });

  it('binary-format string → z.instanceof(Blob) (matches the Blob TS type)', () => {
    expect(expr({ kind: 'scalar', scalar: 'string', metadata: { format: 'binary' } })).toBe(
      'z.instanceof(Blob)'
    );
  });
});

describe('schemaToZodExpression — object', () => {
  it('emits required and optional properties', () => {
    const out = expr({
      kind: 'object',
      properties: [
        { name: 'id', schema: { kind: 'scalar', scalar: 'integer' }, required: true },
        { name: 'name', schema: { kind: 'scalar', scalar: 'string' }, required: false },
      ],
    });
    expect(out).toContain('z.object({');
    expect(out).toContain('id: z.number().int()');
    expect(out).toContain('name: z.string().optional()');
  });

  it('quotes non-identifier keys', () => {
    const out = expr({
      kind: 'object',
      properties: [
        { name: 'x-trace', schema: { kind: 'scalar', scalar: 'string' }, required: true },
      ],
    });
    expect(out).toContain('"x-trace": z.string()');
  });

  it('emits an empty object literal for no properties', () => {
    expect(expr({ kind: 'object', properties: [] })).toBe('z.object({})');
  });
});

describe('schemaToZodExpression — composites', () => {
  it('array → z.array(items)', () => {
    expect(expr({ kind: 'array', items: { kind: 'scalar', scalar: 'string' } })).toBe(
      'z.array(z.string())'
    );
  });

  it('record → z.record(z.string(), value)', () => {
    expect(expr({ kind: 'record', value: { kind: 'scalar', scalar: 'number' } })).toBe(
      'z.record(z.string(), z.number())'
    );
  });

  it('ref → z.lazy typed with the client type', () => {
    expect(expr({ kind: 'ref', name: 'pet' })).toBe(
      'z.lazy((): z.ZodType<Sdk.pet, any> => PetSchema as z.ZodType<any, any>)'
    );
  });

  it('omit → <Base>Schema.omit({ k: true })', () => {
    expect(expr({ kind: 'omit', base: 'pet', keys: ['id', 'x-trace'] })).toBe(
      'PetSchema.omit({ id: true, "x-trace": true })'
    );
  });
});

describe('schemaToZodExpression — literals and enums', () => {
  it('string literal → z.literal("a")', () => {
    expect(expr({ kind: 'literal', value: 'a' })).toBe('z.literal("a")');
  });

  it('number literal → z.literal(1)', () => {
    expect(expr({ kind: 'literal', value: 1 })).toBe('z.literal(1)');
  });

  it('negative number literal uses a prefix-unary minus', () => {
    expect(expr({ kind: 'literal', value: -2 })).toBe('z.literal(-2)');
  });

  it('boolean literal → z.literal(true)', () => {
    expect(expr({ kind: 'literal', value: true })).toBe('z.literal(true)');
    expect(expr({ kind: 'literal', value: false })).toBe('z.literal(false)');
  });

  it('all-string enum → z.enum([…])', () => {
    expect(expr({ kind: 'enum', scalar: 'string', values: ['a', 'b'] })).toBe('z.enum(["a", "b"])');
  });

  it('mixed/number enum → z.union of literals', () => {
    expect(expr({ kind: 'enum', scalar: 'number', values: [1, 2] })).toBe(
      'z.union([z.literal(1), z.literal(2)])'
    );
  });
});

describe('schemaToZodExpression — unions and intersections', () => {
  it('multi-member union → z.union([…])', () => {
    expect(
      expr({
        kind: 'union',
        members: [
          { kind: 'scalar', scalar: 'string' },
          { kind: 'scalar', scalar: 'number' },
        ],
      })
    ).toBe('z.union([z.string(), z.number()])');
  });

  /** Render `X` next to the `Beverage` and `Dessert` members and return its expression. */
  function unionExpr(
    union: SchemaModel,
    category: { beverage?: SchemaModel; dessert?: SchemaModel } = {}
  ): string {
    const member = (schema: SchemaModel): SchemaModel => ({
      kind: 'intersection',
      members: [
        {
          kind: 'object',
          properties: [{ name: 'category', schema, required: true }],
        },
        { kind: 'ref', name: 'MenuBaseItem' },
      ],
    });
    const out = render(
      apiModel({
        schemas: [
          { name: 'MenuBaseItem', schema: { kind: 'object', properties: [] } },
          {
            name: 'Beverage',
            schema: member(
              category.beverage ?? { kind: 'enum', scalar: 'string', values: ['beverage', 'drink'] }
            ),
          },
          {
            name: 'Dessert',
            schema: member(category.dessert ?? { kind: 'literal', value: 'dessert' }),
          },
          { name: 'X', schema: union },
        ],
      })
    );
    return out
      .split('\n')
      .find((line) => line.startsWith('export const XSchema = '))!
      .replace('export const XSchema = ', '')
      .replace(/;$/, '');
  }

  const refs: SchemaModel[] = [
    { kind: 'ref', name: 'Beverage' },
    { kind: 'ref', name: 'Dessert' },
  ];
  const fullMapping = [
    { value: 'beverage', schemaName: 'Beverage' },
    { value: 'drink', schemaName: 'Beverage' },
    { value: 'dessert', schemaName: 'Dessert' },
  ];

  it('discriminator pinned as required in every member → z.discriminatedUnion, one option per member', () => {
    expect(
      unionExpr({
        kind: 'union',
        members: refs,
        discriminator: { propertyName: 'category', mapping: fullMapping },
      })
    ).toBe(
      'z.discriminatedUnion("category", [' +
        `z.looseObject({ category: z.literal(["beverage", "drink"]) }).pipe(${refTo('Beverage')}), ` +
        `z.looseObject({ category: z.literal("dessert") }).pipe(${refTo('Dessert')})])`
    );
  });

  it('discriminator mapping that misses a member stays z.union', () => {
    expect(
      unionExpr({
        kind: 'union',
        members: refs,
        discriminator: {
          propertyName: 'category',
          mapping: [{ value: 'beverage', schemaName: 'Beverage' }],
        },
      })
    ).toBe(`z.union([${refTo('Beverage')}, ${refTo('Dessert')}])`);
  });

  it('member that does not pin the discriminator to a literal or enum stays z.union', () => {
    expect(
      unionExpr(
        {
          kind: 'union',
          members: refs,
          discriminator: { propertyName: 'category', mapping: fullMapping },
        },
        { dessert: { kind: 'scalar', scalar: 'string' } }
      )
    ).toMatch(/^z\.union\(/);
  });

  it('member whose enum allows more values than its mapping stays z.union', () => {
    expect(
      unionExpr(
        {
          kind: 'union',
          members: refs,
          discriminator: { propertyName: 'category', mapping: fullMapping },
        },
        { dessert: { kind: 'enum', scalar: 'string', values: ['beverage', 'dessert'] } }
      )
    ).toMatch(/^z\.union\(/);
  });

  it('inline member stays z.union', () => {
    expect(
      unionExpr({
        kind: 'union',
        members: [
          { kind: 'ref', name: 'Beverage' },
          { kind: 'object', properties: [] },
        ],
        discriminator: {
          propertyName: 'category',
          mapping: [{ value: 'beverage', schemaName: 'Beverage' }],
        },
      })
    ).toMatch(/^z\.union\(/);
  });

  it('union without a discriminator stays z.union, even when its members pin a shared literal', () => {
    expect(
      unionExpr(
        { kind: 'union', members: refs },
        { beverage: { kind: 'literal', value: 'beverage' } }
      )
    ).toBe(`z.union([${refTo('Beverage')}, ${refTo('Dessert')}])`);
  });

  it('single-member union collapses to the member', () => {
    expect(expr({ kind: 'union', members: [{ kind: 'scalar', scalar: 'boolean' }] })).toBe(
      'z.boolean()'
    );
  });

  it('intersection chains .and', () => {
    expect(
      expr({
        kind: 'intersection',
        members: [
          { kind: 'ref', name: 'A' },
          { kind: 'ref', name: 'B' },
          { kind: 'ref', name: 'C' },
        ],
      })
    ).toBe(`${refTo('A')}.and(${refTo('B')}).and(${refTo('C')})`);
  });
});

describe('schemaToZodExpression — null and unknown', () => {
  it('null → z.null()', () => {
    expect(expr({ kind: 'null' })).toBe('z.null()');
  });

  it('unknown → z.unknown()', () => {
    expect(expr({ kind: 'unknown' })).toBe('z.unknown()');
  });
});

describe('schemaToZodExpression — refinements', () => {
  it('string min/max/pattern', () => {
    expect(
      expr({
        kind: 'scalar',
        scalar: 'string',
        metadata: { minLength: 1, maxLength: 5, pattern: '^a.+$' },
      })
    ).toBe('z.string().min(1).max(5).regex(new RegExp("^a.+$"))');
  });

  it('number bounds and exclusive bounds', () => {
    expect(
      expr({
        kind: 'scalar',
        scalar: 'number',
        metadata: { minimum: 0, maximum: 10, exclusiveMinimum: 1, exclusiveMaximum: 9 },
      })
    ).toBe('z.number().min(0).max(10).gt(1).lt(9)');
  });

  it('integer keeps .int() before bounds', () => {
    expect(expr({ kind: 'scalar', scalar: 'integer', metadata: { minimum: -5, maximum: 5 } })).toBe(
      'z.number().int().min(-5).max(5)'
    );
  });

  it('array min/max items', () => {
    expect(
      expr({
        kind: 'array',
        items: { kind: 'scalar', scalar: 'string' },
        metadata: { minItems: 1, maxItems: 3 },
      })
    ).toBe('z.array(z.string()).min(1).max(3)');
  });

  it('ignores metadata on kinds without a stable refinement (e.g. boolean)', () => {
    expect(expr({ kind: 'scalar', scalar: 'boolean', metadata: { minimum: 1 } })).toBe(
      'z.boolean()'
    );
  });

  it('emits only the string refinements that are set (others skipped)', () => {
    expect(expr({ kind: 'scalar', scalar: 'string', metadata: { maxLength: 5 } })).toBe(
      'z.string().max(5)'
    );
  });

  it('emits only the number refinements that are set (others skipped)', () => {
    expect(expr({ kind: 'scalar', scalar: 'number', metadata: { maximum: 9 } })).toBe(
      'z.number().max(9)'
    );
    expect(expr({ kind: 'scalar', scalar: 'number', metadata: { exclusiveMaximum: 9 } })).toBe(
      'z.number().lt(9)'
    );
  });

  it('emits only the array refinements that are set (others skipped)', () => {
    expect(
      expr({
        kind: 'array',
        items: { kind: 'scalar', scalar: 'string' },
        metadata: { maxItems: 3 },
      })
    ).toBe('z.array(z.string()).max(3)');
    expect(
      expr({
        kind: 'array',
        items: { kind: 'scalar', scalar: 'string' },
        metadata: { minItems: 1 },
      })
    ).toBe('z.array(z.string()).min(1)');
  });

  it('an empty metadata object adds no refinements', () => {
    expect(expr({ kind: 'scalar', scalar: 'string', metadata: {} })).toBe('z.string()');
  });
});

describe('renderZodModule', () => {
  it('returns empty string when there is nothing to emit', () => {
    expect(render(apiModel())).toBe('');
  });

  it('emits the z import and one export const per schema', () => {
    const schemas: NamedSchemaModel[] = [
      {
        name: 'Pet',
        schema: {
          kind: 'object',
          properties: [
            { name: 'id', schema: { kind: 'scalar', scalar: 'integer' }, required: true },
            { name: 'tag', schema: { kind: 'scalar', scalar: 'string' }, required: false },
          ],
        },
      },
    ];
    const out = render(apiModel({ schemas }));
    expect(out).toContain('import { z } from "zod/v4";');
    expect(out).toContain('export const PetSchema = z.object({');
    // No operation has a JSON body -> no validation surface.
    expect(out).not.toContain('operationSchemas');
    expect(out).not.toContain('zodValidation');
  });
});

describe('renderZodModule — refs', () => {
  const string: SchemaModel = { kind: 'scalar', scalar: 'string' };
  const ref = (name: string): SchemaModel => ({ kind: 'ref', name });
  const literal = (value: string): SchemaModel => ({ kind: 'literal', value });
  const categoryAndTag: NamedSchemaModel[] = [
    {
      name: 'Category',
      schema: {
        kind: 'object',
        properties: [
          { name: 'parent', schema: ref('Category'), required: false },
          {
            name: 'subcategories',
            schema: { kind: 'array', items: ref('Category') },
            required: false,
          },
          { name: 'tag', schema: ref('Tag'), required: true },
        ],
      },
    },
    {
      name: 'Tag',
      schema: {
        kind: 'object',
        properties: [{ name: 'category', schema: ref('Category'), required: false }],
      },
    },
  ];

  it('types every ref with the client type of its schema', () => {
    const out = render(apiModel({ schemas: categoryAndTag }));
    expect(out).toContain(
      'parent: z.lazy((): z.ZodType<Sdk.Category, any> => CategorySchema as z.ZodType<any, any>).optional()'
    );
    expect(out).toContain(
      'subcategories: z.array(z.lazy((): z.ZodType<Sdk.Category, any> => CategorySchema as z.ZodType<any, any>)).optional()'
    );
    expect(out).toContain(
      'tag: z.lazy((): z.ZodType<Sdk.Tag, any> => TagSchema as z.ZodType<any, any>)'
    );
    expect(out).toContain(
      'category: z.lazy((): z.ZodType<Sdk.Category, any> => CategorySchema as z.ZodType<any, any>).optional()'
    );
    expect(out).not.toContain('get ');
    expect(out).not.toContain('z.ZodType =>');
  });

  it('refers to the client type by the schema name', () => {
    const out = render(
      apiModel({
        schemas: [
          {
            name: 'root',
            schema: {
              kind: 'object',
              properties: [{ name: 'child', schema: ref('root'), required: false }],
            },
          },
        ],
      })
    );
    expect(out).toContain('export const RootSchema = z.object({');
    expect(out).toContain(
      'child: z.lazy((): z.ZodType<Sdk.root, any> => RootSchema as z.ZodType<any, any>).optional()'
    );
  });

  it('imports the client types once when a ref is emitted', () => {
    const out = render(apiModel({ schemas: categoryAndTag }));
    expect(out).toContain(
      'import { z } from "zod/v4";\nimport type * as Sdk from "./client.js";\n'
    );
    expect(out.match(/import type \* as Sdk/g)).toHaveLength(1);
  });

  it('does not import the client types without a ref', () => {
    const out = render(
      apiModel({
        schemas: [{ name: 'Name', schema: string }],
        services: [
          {
            name: 'Default',
            operations: [
              operation({
                name: 'getName',
                successResponses: [
                  response({
                    schema: {
                      kind: 'object',
                      properties: [{ name: 'name', schema: string, required: true }],
                    },
                  }),
                ],
              }),
            ],
          },
        ],
      })
    );
    expect(out).toContain('operationSchemas');
    expect(out).not.toContain('Sdk');
  });

  it('types a discriminated union member with its client type so that pipe compiles', () => {
    const out = render(
      apiModel({
        schemas: [
          {
            name: 'Folder',
            schema: {
              kind: 'object',
              properties: [
                { name: 'kind', schema: literal('folder'), required: true },
                { name: 'entries', schema: { kind: 'array', items: ref('Entry') }, required: true },
              ],
            },
          },
          {
            name: 'File',
            schema: {
              kind: 'object',
              properties: [{ name: 'kind', schema: literal('file'), required: true }],
            },
          },
          {
            name: 'Entry',
            schema: {
              kind: 'union',
              members: [ref('File'), ref('Folder')],
              discriminator: {
                propertyName: 'kind',
                mapping: [
                  { value: 'file', schemaName: 'File' },
                  { value: 'folder', schemaName: 'Folder' },
                ],
              },
            },
          },
        ],
      })
    );
    expect(out).toContain(
      'export const EntrySchema = z.discriminatedUnion("kind", [' +
        'z.looseObject({ kind: z.literal("file") }).pipe(z.lazy((): z.ZodType<Sdk.File, any> => FileSchema as z.ZodType<any, any>)), ' +
        'z.looseObject({ kind: z.literal("folder") }).pipe(z.lazy((): z.ZodType<Sdk.Folder, any> => FolderSchema as z.ZodType<any, any>))]);'
    );
  });

  it('renders a long chain of refs without a cycle', () => {
    const length = 20000;
    const schemas: NamedSchemaModel[] = Array.from({ length }, (_, index) => ({
      name: `Link${index}`,
      schema: index === length - 1 ? string : ref(`Link${index + 1}`),
    }));
    const out = render(apiModel({ schemas }));
    expect(out).toContain(`export const Link0Schema = ${refTo('Link1')};`);
    expect(out).toContain(`export const Link19998Schema = ${refTo('Link19999')};`);
  });

  it('types the refs of an operation body', () => {
    const out = render(
      apiModel({
        schemas: [{ name: 'Link0', schema: string }],
        services: [
          {
            name: 'Default',
            operations: [
              operation({
                name: 'getLinks',
                successResponses: [
                  response({
                    schema: {
                      kind: 'object',
                      properties: [{ name: 'data', schema: ref('Link0'), required: false }],
                    },
                  }),
                ],
              }),
            ],
          },
        ],
      })
    );
    expect(out).toContain(`data: ${refTo('Link0')}.optional()`);
  });
});

describe('renderZodModule — operation validation surface', () => {
  const model = (op: Parameters<typeof operation>[0]) =>
    apiModel({ services: [{ name: 'Default', operations: [operation(op)] }] });

  it('maps a JSON request body and response by operationId and emits the middleware', () => {
    const out = render(
      model({
        name: 'createOrder',
        method: 'post',
        requestBody: {
          contentType: 'application/json',
          schema: { kind: 'ref', name: 'OrderInput' },
          required: true,
        },
        successResponses: [response({ schema: { kind: 'ref', name: 'Order' } })],
      })
    );
    expect(out).toContain('export const operationSchemas: {');
    expect(out).toContain(
      `createOrder: { request: ${refTo('OrderInput')}, response: ${refTo('Order')} }`
    );
    expect(out).toContain('export function zodValidation(');
    expect(out).toContain('export class ZodValidationError extends Error {');
  });

  it('keys operationSchemas by the SPEC operationId (quoted when not an identifier)', () => {
    // The middleware looks entries up by `ctx.operation.id`, which is the spec's
    // operationId — a sanitized-away name (`list-orders` → `list_orders`) must not leak
    // into the keys or every lookup for that operation misses.
    const out = render(
      model({
        name: 'list_orders',
        specName: 'list-orders',
        method: 'get',
        successResponses: [response({ schema: { kind: 'ref', name: 'Order' } })],
      })
    );
    expect(out).toContain(`"list-orders": { response: ${refTo('Order')} }`);
    expect(out).not.toContain('list_orders:');
  });

  it('annotates the map with z.ZodType so declaration emit stays small (TS7056)', () => {
    const out = render(
      model({
        name: 'createOrder',
        method: 'post',
        requestBody: {
          contentType: 'application/json',
          schema: { kind: 'ref', name: 'OrderInput' },
          required: true,
        },
        successResponses: [response({ schema: { kind: 'ref', name: 'Order' } })],
      })
    );
    expect(out).toContain(
      'createOrder: {\n        request: z.ZodType;\n        response: z.ZodType;\n    };'
    );
  });

  it('distributes a readOnly omit into an allOf intersection instead of calling .omit on it', () => {
    const out = render(
      apiModel({
        schemas: [
          {
            name: 'Base',
            schema: {
              kind: 'object',
              properties: [
                { name: 'id', schema: { kind: 'scalar', scalar: 'string' }, required: true },
                { name: 'name', schema: { kind: 'scalar', scalar: 'string' }, required: true },
              ],
            },
          },
          {
            name: 'Combined',
            schema: {
              kind: 'intersection',
              members: [
                { kind: 'ref', name: 'Base' },
                {
                  kind: 'object',
                  properties: [
                    {
                      name: 'extra',
                      schema: { kind: 'scalar', scalar: 'string' },
                      required: false,
                    },
                  ],
                },
              ],
            },
          },
        ],
        services: [
          {
            name: 'Default',
            operations: [
              operation({
                name: 'createCombined',
                method: 'post',
                requestBody: {
                  contentType: 'application/json',
                  schema: { kind: 'omit', base: 'Combined', keys: ['id'] },
                  required: true,
                },
              }),
            ],
          },
        ],
      })
    );
    // ZodIntersection has no .omit — the omission lands on the object members instead.
    expect(out).not.toContain('CombinedSchema.omit');
    expect(out).toContain('BaseSchema.omit({ id: true })');
  });

  it('renders an inline (non-ref) body schema in place', () => {
    const out = render(
      model({
        name: 'ping',
        successResponses: [
          response({
            schema: {
              kind: 'object',
              properties: [
                { name: 'ok', schema: { kind: 'scalar', scalar: 'boolean' }, required: true },
              ],
            },
          }),
        ],
      })
    );
    expect(out).toContain('ping: { response: z.object(');
  });

  it('skips SSE operations and non-JSON bodies', () => {
    const out = render(
      apiModel({
        schemas: [{ name: 'Keep', schema: { kind: 'scalar', scalar: 'string' } }],
        services: [
          {
            name: 'Default',
            operations: [
              operation({
                name: 'stream',
                successResponses: [
                  response({
                    contentType: 'text/event-stream',
                    schema: { kind: 'ref', name: 'Keep' },
                  }),
                ],
              }),
              operation({
                name: 'upload',
                method: 'post',
                requestBody: {
                  contentType: 'application/octet-stream',
                  schema: { kind: 'scalar', scalar: 'string' },
                  required: true,
                },
              }),
            ],
          },
        ],
      })
    );
    expect(out).toContain('export const KeepSchema');
    expect(out).not.toContain('operationSchemas');
  });
});

describe('schemaToZodExpression — direct export', () => {
  it('is callable directly and returns the expression source text', () => {
    expect(schemaToZodExpression({ kind: 'scalar', scalar: 'string' })).toBe('z.string()');
  });
});

describe('erasable TypeScript', () => {
  // The generated CLI imports this module and runs under `node
  // --experimental-strip-types`, which rejects anything needing a transform.
  const out = render(
    apiModel({
      schemas: [
        {
          name: 'Order',
          schema: {
            kind: 'object',
            properties: [
              { name: 'id', schema: { kind: 'scalar', scalar: 'string' }, required: true },
            ],
          },
        },
      ],
      services: [
        {
          name: 'Orders',
          operations: [
            operation({
              name: 'createOrder',
              method: 'post',
              requestBody: {
                contentType: 'application/json',
                required: true,
                schema: { kind: 'ref', name: 'Order' },
              },
              successResponses: [response({ schema: { kind: 'ref', name: 'Order' } })],
            }),
          ],
        },
      ],
    })
  );

  it('declares error fields instead of using constructor parameter properties', () => {
    expect(out).toContain('class ZodValidationError');
    // `constructor(readonly x: string)` fails strip-only mode.
    expect(out).not.toMatch(/constructor\([^)]*\breadonly\b/s);
    expect(out).toContain('readonly operationId: string;');
    expect(out).toContain('this.operationId = operationId;');
  });

  it('emits no construct that type stripping cannot erase', () => {
    for (const construct of [
      /\benum /,
      /\bnamespace /,
      /\bdeclare /,
      /\bprivate /,
      /\bprotected /,
    ]) {
      expect(out).not.toMatch(construct);
    }
  });
});

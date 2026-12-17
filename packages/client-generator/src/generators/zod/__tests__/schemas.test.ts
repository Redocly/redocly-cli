import { apiModel, operation, response } from '../../../__tests__/fixtures.js';
import type { NamedSchemaModel, SchemaModel } from '../../../intermediate-representation/index.js';
import { renderZodModule, schemaToZodExpression } from '../schemas.js';

/** Print a single expression by wrapping it in a throwaway const. */
function expr(schema: SchemaModel): string {
  return renderZodModule(apiModel({ schemas: [{ name: 'X', schema }] }))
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

  it('ref → z.lazy(() => <Name>Schema)', () => {
    expect(expr({ kind: 'ref', name: 'pet' })).toBe('z.lazy(() => PetSchema)');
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
    const out = renderZodModule(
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
        'z.looseObject({ category: z.literal(["beverage", "drink"]) }).pipe(z.lazy(() => BeverageSchema)), ' +
        'z.looseObject({ category: z.literal("dessert") }).pipe(z.lazy(() => DessertSchema))])'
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
    ).toBe('z.union([z.lazy(() => BeverageSchema), z.lazy(() => DessertSchema)])');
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
    ).toBe('z.union([z.lazy(() => BeverageSchema), z.lazy(() => DessertSchema)])');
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
          { kind: 'ref', name: 'a' },
          { kind: 'ref', name: 'b' },
          { kind: 'ref', name: 'c' },
        ],
      })
    ).toBe('z.lazy(() => ASchema).and(z.lazy(() => BSchema)).and(z.lazy(() => CSchema))');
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
    expect(renderZodModule(apiModel())).toBe('');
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
    const out = renderZodModule(apiModel({ schemas }));
    expect(out).toContain('import { z } from "zod/v4";');
    expect(out).toContain('export const PetSchema = z.object({');
    // No operation has a JSON body -> no validation surface.
    expect(out).not.toContain('operationSchemas');
    expect(out).not.toContain('zodValidation');
  });
});

describe('renderZodModule — schemas that refer to themselves', () => {
  const string: SchemaModel = { kind: 'scalar', scalar: 'string' };

  it('reads the ref of a schema to itself in a property getter', () => {
    const out = renderZodModule(
      apiModel({
        schemas: [
          {
            name: 'Category',
            schema: {
              kind: 'object',
              properties: [
                { name: 'name', schema: string, required: true },
                {
                  name: 'subcategories',
                  schema: { kind: 'array', items: { kind: 'ref', name: 'Category' } },
                  required: false,
                },
              ],
            },
          },
        ],
      })
    );
    expect(out).toContain(
      [
        '    get subcategories() {',
        '        return z.array(CategorySchema).optional();',
        '    }',
      ].join('\n')
    );
  });

  it('types only the closing ref as z.ZodType in a cycle of several schemas', () => {
    const out = renderZodModule(
      apiModel({
        schemas: [
          {
            name: 'Tree',
            schema: {
              kind: 'union',
              members: [
                { kind: 'ref', name: 'TreeLeaf' },
                { kind: 'ref', name: 'TreeNode' },
              ],
            },
          },
          {
            name: 'TreeLeaf',
            schema: {
              kind: 'object',
              properties: [{ name: 'value', schema: string, required: true }],
            },
          },
          {
            name: 'TreeNode',
            schema: {
              kind: 'object',
              properties: [
                {
                  name: 'children',
                  schema: { kind: 'array', items: { kind: 'ref', name: 'Tree' } },
                  required: true,
                },
                { name: 'first', schema: { kind: 'ref', name: 'TreeLeaf' }, required: false },
              ],
            },
          },
        ],
      })
    );
    expect(out).toContain(
      'export const TreeSchema = z.union([z.lazy(() => TreeLeafSchema), z.lazy(() => TreeNodeSchema)]);'
    );
    expect(out).toContain('children: z.array(z.lazy((): z.ZodType => TreeSchema))');
    expect(out).toContain('first: z.lazy(() => TreeLeafSchema).optional()');
  });

  it('types the ref of a schema to itself as z.ZodType outside an object property', () => {
    const out = renderZodModule(
      apiModel({
        schemas: [
          {
            name: 'JsonValue',
            schema: {
              kind: 'union',
              members: [string, { kind: 'array', items: { kind: 'ref', name: 'JsonValue' } }],
            },
          },
        ],
      })
    );
    expect(out).toContain(
      'export const JsonValueSchema = z.union([z.string(), z.array(z.lazy((): z.ZodType => JsonValueSchema))]);'
    );
  });

  it('types a discriminated union member that closes a cycle so that pipe compiles', () => {
    const literal = (value: string): SchemaModel => ({ kind: 'literal', value });
    const out = renderZodModule(
      apiModel({
        schemas: [
          {
            name: 'Folder',
            schema: {
              kind: 'object',
              properties: [
                { name: 'kind', schema: literal('folder'), required: true },
                {
                  name: 'entries',
                  schema: { kind: 'array', items: { kind: 'ref', name: 'Entry' } },
                  required: true,
                },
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
              members: [
                { kind: 'ref', name: 'File' },
                { kind: 'ref', name: 'Folder' },
              ],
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
    expect(out).toContain('entries: z.array(z.lazy(() => EntrySchema))');
    expect(out).toContain(
      'export const EntrySchema = z.discriminatedUnion("kind", [' +
        'z.looseObject({ kind: z.literal("file") }).pipe(z.lazy(() => FileSchema)), ' +
        'z.looseObject({ kind: z.literal("folder") }).pipe(z.lazy((): z.ZodType<unknown, any> => FolderSchema))]);'
    );
  });

  it('types a discriminated union member that refers to its own schema so that pipe compiles', () => {
    const literal = (value: string): SchemaModel => ({ kind: 'literal', value });
    const out = renderZodModule(
      apiModel({
        schemas: [
          {
            name: 'Folder',
            schema: {
              kind: 'object',
              properties: [
                { name: 'kind', schema: literal('folder'), required: true },
                {
                  name: 'child',
                  schema: {
                    kind: 'union',
                    members: [
                      { kind: 'ref', name: 'File' },
                      { kind: 'ref', name: 'Folder' },
                    ],
                    discriminator: {
                      propertyName: 'kind',
                      mapping: [
                        { value: 'file', schemaName: 'File' },
                        { value: 'folder', schemaName: 'Folder' },
                      ],
                    },
                  },
                  required: false,
                },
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
        ],
      })
    );
    expect(out).toContain('    get child() {');
    expect(out).toContain(
      'z.looseObject({ kind: z.literal("folder") }).pipe(z.lazy((): z.ZodType<unknown, any> => FolderSchema))'
    );
  });

  it('renders a long chain of refs without a cycle', () => {
    const length = 20000;
    const schemas: NamedSchemaModel[] = Array.from({ length }, (_, index) => ({
      name: `Link${index}`,
      schema: index === length - 1 ? string : { kind: 'ref', name: `Link${index + 1}` },
    }));
    const out = renderZodModule(apiModel({ schemas }));
    expect(out).toContain('export const Link0Schema = z.lazy(() => Link1Schema);');
    expect(out).toContain('export const Link19998Schema = z.lazy(() => Link19999Schema);');
  });
});

describe('renderZodModule — inferred types within the limits of tsc', () => {
  const ref = (name: string): SchemaModel => ({ kind: 'ref', name });

  /** `Link0` → `Link1` → … through a `next` property that `link` wraps, optional unless `required`. */
  function chain(
    length: number,
    link: (next: SchemaModel) => SchemaModel,
    required = false
  ): NamedSchemaModel[] {
    return Array.from({ length }, (_, index) => ({
      name: `Link${index}`,
      schema: {
        kind: 'object',
        properties:
          index === length - 1
            ? []
            : [{ name: 'next', schema: link(ref(`Link${index + 1}`)), required }],
      },
    }));
  }

  it('types the ref that would take a run past the depth limit', () => {
    const out = renderZodModule(apiModel({ schemas: chain(10, (next) => next) }));
    expect(out).toContain('next: z.lazy(() => Link1Schema).optional()');
    expect(out).toContain('next: z.lazy((): z.ZodType => Link2Schema).optional()');
    expect(out).toContain('next: z.lazy(() => Link3Schema).optional()');
  });

  it('starts a new run at a ref that an array holds', () => {
    const out = renderZodModule(
      apiModel({ schemas: chain(10, (next) => ({ kind: 'array', items: next })) })
    );
    expect(out).not.toContain('z.ZodType');
  });

  it('starts a new run at a required inline object', () => {
    const inline = (next: SchemaModel): SchemaModel => ({
      kind: 'object',
      properties: [{ name: 'next', schema: next, required: true }],
    });
    const out = renderZodModule(apiModel({ schemas: chain(30, inline, true) }));
    expect(out).not.toContain('z.ZodType');
  });

  it('counts the inline objects of an optional union in the run', () => {
    const action = (next: SchemaModel): SchemaModel => ({
      kind: 'union',
      members: [
        { kind: 'object', properties: [{ name: 'then', schema: next, required: false }] },
        {
          kind: 'object',
          properties: [
            { name: 'stop', schema: { kind: 'scalar', scalar: 'string' }, required: false },
          ],
        },
      ],
    });
    const out = renderZodModule(apiModel({ schemas: chain(6, action) }));
    expect(out).toContain('then: z.lazy(() => Link1Schema).optional()');
    expect(out).toContain('then: z.lazy((): z.ZodType => Link2Schema).optional()');
    expect(out).toContain('then: z.lazy(() => Link3Schema).optional()');
  });

  it('adds the depth at which a schema reaches its getter at every level', () => {
    const schemas: NamedSchemaModel[] = Array.from({ length: 6 }, (_, index) => ({
      name: `Org${index}`,
      schema: {
        kind: 'object',
        properties: [
          {
            name: 'children',
            schema: { kind: 'array', items: ref(`Org${index}`) },
            required: false,
          },
          ...(index < 5 ? [{ name: 'next', schema: ref(`Org${index + 1}`), required: false }] : []),
        ],
      },
    }));
    const out = renderZodModule(apiModel({ schemas }));
    expect(out).toContain('return z.array(Org1Schema).optional();');
    expect(out).toContain('next: z.lazy((): z.ZodType => Org1Schema).optional()');
    expect(out).toContain('next: z.lazy(() => Org2Schema).optional()');
    expect(out).toContain('next: z.lazy((): z.ZodType => Org3Schema).optional()');
    expect(out).toContain('next: z.lazy(() => Org4Schema).optional()');
  });

  it('types the refs that would expand too many schema nodes', () => {
    const leaves: NamedSchemaModel[] = ['Leaf0', 'Leaf1', 'Leaf2'].map((name) => ({
      name,
      schema: {
        kind: 'object',
        properties: Array.from({ length: 3000 }, (_, index) => ({
          name: `p${index}`,
          schema: { kind: 'scalar', scalar: 'string' },
          required: false,
        })),
      },
    }));
    const root: NamedSchemaModel = {
      name: 'Root',
      schema: {
        kind: 'object',
        properties: leaves.map((leaf, index) => ({
          name: `leaf${index}`,
          schema: ref(leaf.name),
          required: false,
        })),
      },
    };
    const out = renderZodModule(apiModel({ schemas: [root, ...leaves] }));
    expect(out).toContain('leaf0: z.lazy(() => Leaf0Schema).optional()');
    expect(out).toContain('leaf1: z.lazy(() => Leaf1Schema).optional()');
    expect(out).toContain('leaf2: z.lazy((): z.ZodType => Leaf2Schema).optional()');
  });

  it('applies the limits to an operation body', () => {
    const out = renderZodModule(
      apiModel({
        schemas: chain(8, (next) => next),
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
    expect(out).toContain('next: z.lazy(() => Link1Schema).optional()');
    expect(out).toContain('data: z.lazy((): z.ZodType => Link0Schema).optional()');
  });
});

describe('renderZodModule — operation validation surface', () => {
  const model = (op: Parameters<typeof operation>[0]) =>
    apiModel({ services: [{ name: 'Default', operations: [operation(op)] }] });

  it('maps a JSON request body and response by operationId and emits the middleware', () => {
    const out = renderZodModule(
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
      'createOrder: { request: z.lazy(() => OrderInputSchema), response: z.lazy(() => OrderSchema) }'
    );
    expect(out).toContain('export function zodValidation(');
    expect(out).toContain('export class ZodValidationError extends Error {');
  });

  it('keys operationSchemas by the SPEC operationId (quoted when not an identifier)', () => {
    // The middleware looks entries up by `ctx.operation.id`, which is the spec's
    // operationId — a sanitized-away name (`list-orders` → `list_orders`) must not leak
    // into the keys or every lookup for that operation misses.
    const out = renderZodModule(
      model({
        name: 'list_orders',
        specName: 'list-orders',
        method: 'get',
        successResponses: [response({ schema: { kind: 'ref', name: 'Order' } })],
      })
    );
    expect(out).toContain('"list-orders": { response: z.lazy(() => OrderSchema) }');
    expect(out).not.toContain('list_orders:');
  });

  it('annotates the map with z.ZodType so declaration emit stays small (TS7056)', () => {
    const out = renderZodModule(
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
    const out = renderZodModule(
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
    const out = renderZodModule(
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
    const out = renderZodModule(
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
  const out = renderZodModule(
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

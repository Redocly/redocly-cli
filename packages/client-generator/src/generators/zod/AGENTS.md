# The `zod` generator — its skill

This file is the generator's DESIGN and governs our own changes: **to change the
generator, edit this skill first, then make the code match it.**

`npm run prepare` compiles it into `eject-assets/skills/zod-generator/SKILL.md`,
the copy that ships to users — that asset is generated, so never edit it by hand.

## What it emits

A standalone `<stem>.zod.ts`: one `export const <Name>Schema` per named IR schema, the
`operationSchemas` request/response map, and a `zodValidation()` middleware.

## Design decisions that must hold

- **The client stays dependency-free.** zod is the CONSUMER's peer dependency; the
  generated client never imports this module, and this module never imports the client.
- **zod 4 only.** The module imports `zod/v4`, the permanent path of the zod 4 API, and
  uses nothing from the zod 3 API.
- **Output-mode-agnostic:** one module beside the client whatever the sdk's layout.
- **Emits nothing** when the model has neither named schemas nor JSON operation bodies —
  an empty file is worse than no file.
- **The module passes strict `tsc`, also for schemas that refer to themselves.** tsc cannot
  infer the type of a const that refers to itself through `z.lazy`. A schema whose only
  cycle is a ref to itself in an object property reads that ref as the bare const in a
  getter (`get subcategories() { return z.array(CategorySchema); }`), so `z.infer` gives
  its full recursive type.
- **Every other cycle** — several schemas that refer to each other, or a ref to itself
  outside an object property — has its closing ref emitted as
  `z.lazy((): z.ZodType => <Name>Schema)`: only that ref loses its inferred type,
  validation is unchanged. The getter form is not used there: with several schemas the
  inferred types grow past the limits of tsc (TS2589, TS7056).
- **Inferred types stay within the limits of tsc.** tsc expands the inferred type of a
  `z.lazy` ref in place and fails (TS2589, and TS7056 under `declaration`) once a type
  nests too many objects through properties or expands too many schema nodes. A ref that
  would take a declaration or an operation body past `MAX_OBJECT_DEPTH` or
  `MAX_EXPANDED_NODES` is typed as `z.ZodType`. Objects nested through an array, a record
  or a union do not count towards the depth, since tsc expands them lazily; a schema with
  a getter counts one level deeper.
- Validation is opt-in at runtime (`use(zodValidation())`), never automatic.
- **Only ERASABLE TypeScript.** The module must run under `node --experimental-strip-types`
  with no build step, so nothing that needs a transform is emitted: no `enum`, no
  `namespace`, and no constructor parameter properties. `ZodValidationError` therefore
  declares its fields and assigns them in the constructor body — `constructor(readonly
  operationId: string)` fails strip-only mode, which is how the generated CLI broke when it
  imported this module.

## Discriminated unions

A union becomes `z.discriminatedUnion` when its discriminator mapping covers exactly its
members, and every member requires the property and sets it to exactly its mapped values
with a literal or an enum, both in one object: a `required` in an `allOf` base is not
read. An error names the failing field of the matching member. Because zod cannot read
the discriminant through an `allOf` intersection, each member is
`z.looseObject({ <prop>: z.literal(<values>) }).pipe(z.lazy(() => <Member>Schema))`.
Any other union stays `z.union`. That includes a union where a member leaves the property
optional, because such a member still accepts values without it, and a union where a
member's enum allows more values than its mapping, because `.pipe()` would not compile.
A member whose ref closes a cycle or would pass the limits above is typed
`z.ZodType<unknown, any>`, an input that `.pipe()` accepts.

## The stage files

`schemas.ts` holds the whole renderer — schema expressions, the `operationSchemas` map,
and the module assembly; `index.ts` is the entry. Naming and literal escaping come from
the TypeScript printer (`@redocly/client-generator/printers/typescript`).

## Ejecting it

`redocly eject-generator zod` copies this generator's TypeScript source folder to
`generators/zod/`, exactly as we wrote it, importing `@redocly/client-generator` and
`@redocly/client-generator/printers/typescript`. Running a `.ts` generator uses Node's
type stripping (Node 22.18, 23.6, or newer); newer built-in versions merge in per file
with `--update`. Change the schema shapes, the naming, or what gets a schema at all, and
regenerate.

## The modify loop

1. Edit this skill: state the new behavior or decision.
2. Change the stage files named above (the entry is plumbing — it rarely moves).
3. Verify: `npm run compile`, the folder's unit suites
   (`npx vitest run packages/client-generator/src/generators/zod`),
   the e2e suites for this generator, and the large-description bars
   (`packages/client-generator/tests/e2e/typescript/large-descriptions.test.ts`).

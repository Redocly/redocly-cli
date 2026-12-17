# The `zod` generator — its skill

This file is the generator's DESIGN and governs our own changes: **to change the
generator, edit this skill first, then make the code match it.**

`npm run prepare` compiles it into `eject-assets/skills/zod-generator/SKILL.md`,
the copy that ships to users — that asset is generated, so never edit it by hand.

## What it emits

A `<stem>.zod.ts`: one `export const <Name>Schema` per named IR schema, the
`operationSchemas` request/response map, and a `zodValidation()` middleware.

## Design decisions that must hold

- **The client stays dependency-free.** zod is the CONSUMER's peer dependency; the
  generated client never imports this module, and this module imports only the client's
  types (`import type * as Sdk from "./<stem>.<importExt>"`), so the `typescript` generator
  must run.
- **zod 4 only.** The module imports `zod/v4`, the permanent path of the zod 4 API, and
  uses nothing from the zod 3 API.
- **Output-mode-agnostic:** one module beside the client whatever the sdk's layout.
- **Emits nothing** when the model has neither named schemas nor JSON operation bodies —
  an empty file is worse than no file.
- **Every ref has the type of the client.** A ref is
  `z.lazy((): z.ZodType<Sdk.<Name>, any> => <Name>Schema as z.ZodType<any, any>)`. tsc
  never infers the type of a ref, so the module passes strict `tsc` whatever the cycles
  and the length of the ref chains, and `z.infer` names the client's types. The cast skips
  the check of the schema against the client's type, which fails under
  `exactOptionalPropertyTypes` (zod outputs `T | undefined`) and with `--date-type Date`.
  With `--date-type Date` a ref's `z.infer` is the client's `Date` type while zod returns
  the string. The module compiles only when the client does. A schema with 14 or more
  levels of nested inline objects still fails with TS2589: it has no ref to type.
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
`z.looseObject({ <prop>: z.literal(<values>) }).pipe(<ref to Member>)`; the `any` input
of the ref is what lets `.pipe()` compile.
Any other union stays `z.union`. That includes a union where a member leaves the property
optional, because such a member still accepts values without it, and a union where a
member's enum allows more values than its mapping, because `.pipe()` would not compile.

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

# Code quality standards

Write the simplest code that solves the problem and reads like the file around it.
The rules below are the specific practices this repository enforces — most are also what `/deslop` strips out.

1. No needless wrappers or abstractions.
   Don't wrap a function that's used in one place, and don't add layers for a single caller.
   Plain, readable code beats a clever indirection.

1. No overcomplicated code.
   Keep it simple, understandable, and explainable, and make it fit the existing architecture.

1. Descriptive names.
   Use names like `pkgRootMatch`, `inputPath`, `error` — never single letters or abbreviations like `m`, `p`, `e`.
   This applies across every package and script.

1. Comments match the file.
   Don't add comments that restate the code or exceed the surrounding file's comment density.
   Plain English only.

1. No defensive noise in trusted paths.
   Skip `try/catch` and null checks in code the walker has already validated — add them only where input is genuinely untrusted.

1. No development-only code in production code.
   A fallback, a branch, or an error message that serves only a checkout of this repository is dead code for the user.
   Handle the difference between development and production in the build or in `package.json`, so the code has one path for both.

1. No `process.exit()` in `packages/*/src`, apart from the one call in `commandWrapper` (`packages/cli/src/wrapper.ts`).
   Throw an error instead, such as a `HandledError` for a failure that the user can fix.
   `commandWrapper` catches the error that a command throws, and sets the exit code.
   The `oxlint-redocly-plugin/no-process-exit` lint rule reports a call.

1. No `console` call and no `process.stdout.write()` or `process.stderr.write()` call in `packages/*/src`, apart from the logger itself (`packages/core/src/logger.ts`).
   Call the `logger` instead, which the other packages import from `@redocly/openapi-core`.
   Give a call that needs the stream itself, such as the output stream of `readline`, a lint-disable comment with the reason.
   The `eslint/no-console` and `oxlint-redocly-plugin/no-stdout-stderr-write` lint rules report a call.

1. No `any` to silence the type checker.
   Fix the type instead; the shared type definitions live in `packages/core/src/types/`.
   Try avoiding typecasting (especially double typecasting), except for tests.
   Leave a short comment explaining why the typecasting is necessary.

1. Use ESM import extensions.

1. Import from another package by its published name, for example `@redocly/openapi-core` or `@redocly/respect-core`.
   Do not import its source files by path (`'core/src/typings/openapi.js'`, `'../../core/src/…'`).
   If the package does not export what you need, reexport it from that package's root.

1. Reuse an existing rule name when the same concept already exists for another spec flavor.

1. The repo lints with oxlint and formats with oxfmt (not ESLint/Prettier).
   Run `npm run lint` and `npm run format` before committing.

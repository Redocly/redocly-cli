# Repository architecture

Where things live, so a change lands in the right package.

This is a TypeScript monorepo with npm workspaces containing five packages:

## `packages/core` (@redocly/openapi-core)

The heart of the project.
Handles all OpenAPI/AsyncAPI linting, validation, bundling, and decoration logic.
This package is also used in external apps such as `language-server` and `vs-code-extension`.

Key directories:

- `src/rules/` — Built-in linting rules, organized by spec type (`oas2/`, `oas3/`, `oas3_1/`, `async2/`, `async3/`, `arazzo/`, `common/`). Each rule is its own file.
- `src/config/` — Configuration loading and resolution (reads `redocly.yaml`).
- `src/decorators/` — Built-in decorators for transforming API descriptions.
- `src/bundle/` — Bundling logic that resolves `$ref` across multiple files.
- `src/resolve.ts` — Document resolution for multi-file specs (local and remote).
- `src/runtime-expressions/` — The PEG grammar and the generated parser of Arazzo runtime expressions, used by the Arazzo rules and by Respect.
- `src/types/` — TypeScript type definitions for OAS2, OAS3, AsyncAPI, Arazzo.

## `packages/cli` (@redocly/cli)

User-facing CLI layer built on top of core.
Uses yargs for argument parsing.

- `src/index.ts` — Main command dispatcher.
- `src/commands/` — One file per command.
- Commands use `commandWrapper()` for consistent output, config loading, config linting, and exit codes (0 = success, 1 = execution error, 2 = config error).

## `packages/respect-core` (@redocly/respect-core)

API contract testing framework.
Validates real API responses against OpenAPI/Arazzo specs.
This package is also used outside this repository: Replay runs it in the browser and imports the `./run` and `./runtime-expressions` subpaths.
An export without an importer in this repository can still be in use.

- `src/run.ts` — Test execution logic.
- `src/modules/` — Core testing modules, including runtime expression evaluation.
- `src/modules/logger-output/` — The console output, the totals, and the mapping of the run results to the JSON logs.

## `packages/platform-integration` (@redocly/platform-integration)

Everything that talks to the Redocly platform: the API client, authentication, and the
functions behind the `push`, `push-status`, `login`, `logout`, and `scorecard-classic` commands.
Keep Redocly platform API calls and credential handling here, not in `packages/cli`.
One function here, `getPlatformCredentials`, chooses the credential, and every command gets it
through that function: the API key from `REDOCLY_AUTHORIZATION`, for a command on one project a
short-lived key that the GitHub Actions OIDC token is exchanged for, or the `redocly login` token.
A restriction such as "pull requests accept only a user session" lives next to the API that
enforces it, not in a command.
The package is also published so other programs, such as GitHub actions, can call it, so its
functions take plain options and return data: no `argv`, no spinner, and no printed output.
Scorecard fetching, target matching, and validation report configuration failures as
`HandledError` from core, which the CLI wrapper prints without a stack trace.
The CLI command handler in `packages/cli/src/commands/` maps `argv` to those options, renders the
result, and maps the remaining errors to `HandledError`.

- `src/api/` — the Redocly platform API client, residency and domain resolution, and the wire types.
- `src/auth/` — the OAuth device flow, the encrypted credentials store, `getPlatformCredentials`, and
  the GitHub Actions OIDC exchange.
- `src/push.ts`, `src/push-status.ts` — `pushFiles`, `getPushStatus`, and `waitForDeployment`.
- `src/scorecard-classic/` — fetching a project's scorecard and plugins, target matching, plugin
  evaluation, and `validateScorecard`.

## `packages/client-generator` (@redocly/client-generator)

Experimental package for generating clients from OpenAPI descriptions — the TypeScript client
plus the `python`, `go`, `php`, and `java` SDKs, the generated CLI, and its Markdown reference.

- `src/intermediate-representation/` — the language-neutral API model every generator reads.
- `src/emitters/` — the renderers that turn that model into source text.
- `src/generators/` — one folder per generator: a thin entry plus the design skill it must match.
- `src/authoring/` — the language-neutral toolkit generators are written with, ours and users'.

The package gets the API description as a document and returns the generated files: it never
writes a file, reads `redocly.yaml`, or imports a custom generator.
The `generate-client` command in `packages/cli/src/commands/generate-client/` does those, and
applies the configuration to the description before it passes the document.

## Commands that do a similar job

Commands that do a similar job do it the same way: they reuse the same code where they can, and at least do not contradict each other.

The list below holds examples and is not complete, because such connections appear and disappear:

- `lint` and `respect` check a value against a schema with `createAjv` from `@redocly/openapi-core`.
- `generate-client` and `respect` both build requests from an OpenAPI description.
  The goal is that each implements the specification as the more correct of the two does, and that the TypeScript client shares code with `respect`.
- An option that several commands have, such as `--coverage` of `drift` and `respect`, means the same in each.

The existing discrepancies can stay.
When a change touches what a command shares with another command, tell the user in chat which other command does the same job and whether the change makes them differ, and say it in the PR description, because this is a good time to reconsider how the commands connect.

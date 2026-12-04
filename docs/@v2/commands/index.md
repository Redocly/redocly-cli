---
tocMaxDepth: 2
seo:
  title: Redocly CLI v2 commands
  description: Explore Redocly CLI v2 commands for linting, bundling, building docs, testing Arazzo workflows, checking Markdown, generating SDKs, and platform tasks.
---

# Redocly CLI commands

API authoring commands:

- [`lint`](lint.md) Lint an API description.
- [`split`](split.md) Split an API description into a multi-file structure.
- [`introspect-mcp`](introspect-mcp.md) Introspect an MCP server and record its capabilities in the `x-mcp` extension of an OpenAPI description [experimental feature].

Docs rendering commands:

- [`build-docs`](build-docs.md) Build an API description into an HTML file.
- [`preview`](preview.md) Start a local preview of a Redocly project with one of the product NPM packages.
- [`translate`](translate.md) Generate translation keys for a Redocly project.
- [`eject`](eject.md) Eject and modify components from the core theme in a Redocly project.

Docs linting commands:

- [`recheck`](recheck.md) Lint Markdown prose and structure from the `recheck` block.

CI and delivery commands:

- [`bundle`](bundle.md) Bundle an API description.
- [`diff`](diff.md) Compare two API descriptions and rate each change by the semver bump it requires [experimental feature].
- [`join`](join.md) Join API descriptions [experimental feature].

API testing and drift commands:

- [`respect`](respect.md) Execute API tests described in an Arazzo description.
- [`generate-arazzo`](generate-arazzo.md) Generate an Arazzo description from an OpenAPI description.
- [`proxy`](proxy.md) Capture live HTTP traffic through a reverse proxy into a HAR file [experimental feature].
- [`drift`](drift.md) Detect drift between recorded HTTP traffic and an OpenAPI description [experimental feature].
- [`generate-spec`](generate-spec.md) Infer an OpenAPI description from recorded HTTP traffic [experimental feature].

Quality report commands:

- [`stats`](stats.md) Gather statistics for a document.
- [`score`](score.md) Score an API for integration simplicity and AI agent readiness [experimental feature].
- [`scorecard-classic`](scorecard-classic.md) Evaluate an API against the scorecard configuration of a Redocly project.

SDK generation commands:

- [`generate-client`](generate-client.md) Generate a typed TypeScript client from an OpenAPI description [experimental feature].
- [`eject-generator`](eject-generator.md) Copy a built-in client generator into your repository as an editable file [experimental feature].

Redocly configuration commands:

- [`check-config`](check-config.md) Lint the Redocly configuration file.
- [`inspect-node-types`](inspect-node-types.md) Show the node type the linter assigns to a location in an API description [experimental feature].

Platform commands:

- [`login`](login.md) Log in to Redocly.
- [`logout`](logout.md) Clear your stored credentials.
- [`push`](push.md) Push an API description to the Redocly platform.
- [`push-status`](push-status.md) Track an in-progress push operation to the Redocly platform.

AI agent setup commands:

- [`skills`](skills.md) Install the Redocly CLI agent skills for AI coding agents.

Shell setup commands:

- [`completion`](completion.md) Generate autocomplete commands (includes install instructions).

## Additional options

All commands support these parameters:

`--version` displays the current version of `redocly`.

`--help` displays the help for the command.
If you used a subcommand, it displays the help for that subcommand.
For example:

```bash
npx @redocly/cli@latest lint --help
```

Try these with any of the other commands.

## Case-sensitive file paths

Redocly CLI treats file paths as case-sensitive on every operating system, including macOS and Windows, where file systems ignore letter case by default.
As a result, a command that works on your machine also works on Linux, for example in CI.

Redocly CLI checks the letter case of the following paths:

- The files you pass to a command, including globs and the `--config` file.
- The paths in `redocly.yaml`, such as plugin paths.
- The file paths in a `$ref`.

For example, if the API description file is named `openapi.yaml`, the following command fails, and the error message displays the name to use:

```bash
npx @redocly/cli@latest lint Openapi.yaml
```

Redocly CLI doesn't check output paths, imports inside a plugin, or the paths of the `preview`, `eject`, and `translate` commands.

Redocly CLI finds `redocly.yaml` and `.redocly.lint-ignore.yaml` only when their names are in lowercase.
If one of these files has a name in another letter case, Redocly CLI ignores the file and displays a warning.

## Config file

Redocly CLI has one primary configuration file (`redocly.yaml`), also called the Redocly configuration file.
This file defines all of the configuration options available to you.
These options include the location of your files (for unbundling and bundling) and the linting rules (for validation against the OpenAPI Specification).

The Redocly configuration file must be in your root directory.
If Redocly CLI finds `redocly.yaml` in the root directory, it uses the options set in that file when it executes commands.

For most commands, you can also specify a configuration file with `--config myconfig.yaml` as part of the command.
For example:

```bash
npx @redocly/cli@latest lint --config redocly-official.yaml openapi.yaml
```

For more information, refer to the [Redocly configuration file](../configuration/index.md) docs.

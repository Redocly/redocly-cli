---
tocMaxDepth: 2
seo:
  title: Redocly CLI v2 commands
  description: Explore Redocly CLI v2 commands for linting, bundling, building docs, testing Arazzo workflows, checking Markdown, generating SDKs, and platform tasks.
---

# Redocly CLI commands

**Lint and govern**

- [`lint`](lint.md): Lint an API or Arazzo description.
- [`check-config`](check-config.md): Lint the Redocly configuration file.
- [`score`](score.md): Score an API description for integration simplicity and AI agent readiness (experimental).
- [`scorecard-classic`](scorecard-classic.md): Evaluate an API against the scorecard configuration of a Redocly project.
- [`stats`](stats.md): Show statistics for an API description.
- [`recheck`](recheck.md): Lint Markdown prose and structure.
- [`inspect-node-types`](inspect-node-types.md): Show the node types of an API description, for configurable rules and custom plugins (experimental).

**Manage files**

- [`bundle`](bundle.md): Bundle a multi-file API description into a single file.
- [`split`](split.md): Split an API description into a multi-file structure.
- [`join`](join.md): Join multiple API descriptions into one (experimental).

**Test**

- [`respect`](respect.md): Run the API tests of an Arazzo description against a live API.
- [`generate-arazzo`](generate-arazzo.md): Generate an Arazzo description from an OpenAPI description.

**Docs**

- [`build-docs`](build-docs.md): Build API reference docs from an API description into an HTML file.
- [`preview`](preview.md): Start a local preview of a Redocly project.
- [`translate`](translate.md): Generate translation keys for a Redocly project.
- [`eject`](eject.md): Eject components from the core theme of a Redocly project, to change them.

**Generate**

- [`generate-client`](generate-client.md): Generate typed SDKs and a CLI from an OpenAPI description (experimental).
- [`eject-generator`](eject-generator.md): Copy a built-in client generator into your repository as an editable file (experimental).
- [`generate-spec`](generate-spec.md): Infer an OpenAPI description from recorded HTTP traffic (experimental).
- [`introspect-mcp`](introspect-mcp.md): Record the capabilities of an MCP server in an OpenAPI description (experimental).

**Compare**

- [`diff`](diff.md): Compare two API descriptions and rate each change by the semver bump it requires (experimental).
- [`drift`](drift.md): Detect drift between recorded HTTP traffic and an OpenAPI description (experimental).
- [`proxy`](proxy.md): Capture live HTTP traffic through a reverse proxy into a HAR file (experimental).

**Redocly Platform**

- [`login`](login.md): Log in to Redocly.
- [`logout`](logout.md): Clear your stored credentials.
- [`push`](push.md): Push an API description to the Redocly Platform.
- [`push-status`](push-status.md): Track a push to the Redocly Platform.

**Tooling**

- [`skills`](skills.md): Install the Redocly agent skills for AI coding agents.
- [`completion`](completion.md): Generate the autocomplete script for your shell.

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

Redocly CLI treats file paths as case-sensitive on every operating system, as Linux does.
This applies to API descriptions and the files they reference, the configuration file, and the plugin and decorator paths in it.
Write each path in the letter case of the name on disk.
For example, if the API description file is named `openapi.yaml`, the following command fails, and the error message displays the name to use:

```bash
npx @redocly/cli@latest lint Openapi.yaml
```

If `redocly.yaml` or `.redocly.lint-ignore.yaml` has a name in another letter case, Redocly CLI ignores the file and displays a warning.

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

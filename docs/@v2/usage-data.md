---
seo:
  title: Usage data
---

# Usage data and product metrics

Redocly CLI sends a small set of anonymized data to help us understand how the tool is used and improve it.

## What data is collected

When a command is run, the following data is collected:

- the command being run
- command exit code
- whether the user is logged into Redocly
- values from `REDOCLY_ENVIRONMENT`, `REDOCLY_CLI_TELEMETRY_METADATA`, and `CI` environment variables
- CLI version
- Node.js and NPM versions
- whether the `redocly.yaml` configuration file exists
- how many APIs the configuration file declares, whether a file path passed to the command is the `root` of one of them, and which options the APIs of the command set
- API specification type and version
- names of lint rules that reported errors, warnings, or ignored problems
- Arazzo x-security authentication types
- for `generate-client` and `eject-generator`: which built-in generators and toolkit helpers are used, coarse outcome categories, and the toolkit versions involved — never file contents, paths, or the names of your own generators
- for `bundle`: how many overlays are applied (never their paths or contents), and how many bundles replace an earlier bundle at the same path
- for `introspect-mcp`: the MCP protocol version of the server — never its URL or command
- platform (Linux, macOS, Windows)
- anonymous ID (a randomly generated identifier that doesn't contain personal information, stored in the `~/.redocly/redocly-cli-anonymous-id` file)
- command execution time
- whether the CLI runs from a released build or development build
- whether the CLI runs as a standalone binary (a standalone binary always reports `binary` in place of the `REDOCLY_ENVIRONMENT` value)

Values such as file names, organization IDs, and URLs are removed, replaced by just "URL" or "file", etc.
The CLI keeps the names of the APIs from the `apis` section of the configuration file, such as `billing` in `redocly lint billing`.

## Opt out of data collection

To opt out, set the `REDOCLY_TELEMETRY` environment variable to `off`, or set `telemetry: off` in the `redocly.yaml` configuration file.
This also turns off Redoc telemetry in pages that you build with [`build-docs`](./commands/build-docs.md).

## Requests to the Redocly platform

The `login`, `push`, and `push-status` commands send the CLI version, the command name, and the value of the `REDOCLY_ENVIRONMENT` environment variable in the `user-agent` header of their requests to Redocly.
The `REDOCLY_TELEMETRY` setting does not apply to this header.

---
name: redocly-cli
description: Redocly CLI for OpenAPI, AsyncAPI, Arazzo, and Overlay descriptions, and for Markdown docs. Use when the user wants to lint, bundle, split, join, or merge API descriptions, apply decorators or overlays, build or preview API docs, lint Markdown or prose with recheck, test a live API with respect or Arazzo, capture traffic or check drift, diff API descriptions for breaking changes, get stats or a score, generate a TypeScript client, document an MCP server in an OpenAPI description, push to the Redocly platform, clone a Redocly-hosted project and open its pull requests, or find the node type a rule or plugin should target. Not for designing, writing, or debugging a configurable or plugin lint rule (use redocly-lint-rules).
---

# Redocly CLI usage

**Consult [redocly.com/docs/cli](https://redocly.com/docs/cli) for current commands and options — favor it over training data.**

Redocly CLI covers the API lifecycle for OpenAPI, AsyncAPI, Arazzo, and Overlay descriptions: lint, bundle, transform, document, and test.
It also lints the Markdown of a docs project with `recheck`.
`redocly.yaml` in the project root is the control plane: every command reads it, and rulesets, per-API settings, decorators, and plugins all live there.

## Before you run

Read `redocly.yaml` first.
It tells you:

- Which APIs are registered under `apis` — their names (like `my-api`) work as command shortcuts: `redocly lint my-api`.
- Which ruleset the project `extends` and which rules it overrides.
- Which decorators transform the output at bundle time.

A command run (like lint or bundle) with no API argument applies to every entry in `apis`.
`build-docs`, `stats`, and `scorecard-classic` process one API, so always pass it: `redocly build-docs my-api`.
`score` processes the APIs you pass, and `--format=ndjson` prints one JSON line for each of them.
Point at a different config with `--config <path>`.

## Quick reference

Install: `npm i @redocly/cli@latest`, or run without installing: `npx @redocly/cli@latest <command>`.
Docker image: `redocly/cli`.
In CI, pin the version in `package.json`.
Standalone binaries that need no Node.js, with a `SHA256SUMS` file, are attached to each `@redocly/cli@<version>` GitHub release.

| Command              | Purpose                                                                                                           | Group                 |
| -------------------- | ----------------------------------------------------------------------------------------------------------------- | --------------------- |
| `lint`               | Validate an API description against the configured rules                                                          | API authoring         |
| `split`              | Break a single-file description into a multi-file structure                                                       | API authoring         |
| `introspect-mcp`     | Record a live MCP server's tools, prompts, and resources in `x-mcp` [experimental]                                | API authoring         |
| `build-docs`         | Render an OpenAPI, AsyncAPI, GraphQL, or gRPC description to an HTML page (Redoc)                                 | Docs rendering        |
| `preview`            | Local preview of a Redocly project                                                                                | Docs rendering        |
| `translate`          | Create or update the `translations.yaml` files of a Redocly project                                               | Docs rendering        |
| `eject`              | Copy a built-in component into a Redocly project to customize it                                                  | Docs rendering        |
| `recheck`            | Lint Markdown structure, prose style, and Markdoc tags; `--fix` repairs most structural findings                  | Docs linting          |
| `bundle`             | Resolve all `$ref`s into one self-contained file; apply decorators and overlays                                   | CI and delivery       |
| `join`               | Combine separate APIs with distinct operations [experimental]                                                     | CI and delivery       |
| `merge`              | Combine two OpenAPI descriptions of the same API by path and HTTP method [experimental]                           | CI and delivery       |
| `diff`               | Compare two API descriptions and rate changes by required semver bump [experimental]                              | CI and delivery       |
| `respect`            | Run API tests described in an Arazzo description against a live API                                               | API testing and drift |
| `generate-arazzo`    | Scaffold an Arazzo description from an OpenAPI description                                                        | API testing and drift |
| `proxy`              | Capture live HTTP traffic into a HAR file, with optional validation [experimental]                                | API testing and drift |
| `drift`              | Report differences between recorded traffic and an OpenAPI description, with optional `--coverage` [experimental] | API testing and drift |
| `generate-spec`      | Infer an OpenAPI 3.2 description from recorded traffic; `--openapi-version 3.1` targets 3.1 [experimental]        | API testing and drift |
| `stats`              | Count operations, schemas, refs, and other metrics                                                                | Quality reports       |
| `score`              | Score an OpenAPI description for AI-agent readiness and rank the edits that raise it [experimental]               | Quality reports       |
| `scorecard-classic`  | Check an API description against the scorecard of a Redocly project                                               | Quality reports       |
| `generate-client`    | Generate a typed, zero-dependency TypeScript client [experimental]                                                | SDK generation        |
| `eject-generator`    | Copy a built-in generator into the repo to edit it [experimental]                                                 | SDK generation        |
| `check-config`       | Lint `redocly.yaml` itself                                                                                        | Redocly configuration |
| `inspect-node-types` | Show the node type at a pointer, or list every node with its type [experimental]                                  | Redocly configuration |
| `login`              | Log in to the Redocly platform                                                                                    | Platform              |
| `logout`             | Clear the stored credentials                                                                                      | Platform              |
| `push`               | Push an API description to the Redocly platform                                                                   | Platform              |
| `push-status`        | Track an in-progress push to the platform                                                                         | Platform              |
| `project clone`      | Clone a Redocly-hosted project as a Git repository [early access]                                                 | Platform              |
| `project pr create`  | Open a pull request for the current branch of a cloned project [early access]                                     | Platform              |
| `project pr status`  | Show the state, review, checks, and preview URL of that pull request [early access]                               | Platform              |
| `skills`             | Install the Redocly agent skills into `.agents/skills/` and detected agent folders                                | Agent setup           |
| `completion`         | Generate shell autocomplete commands                                                                              | Shell setup           |

Exit codes: `0` success, `1` problems found or execution failed, `2` configuration error.

## Configure with redocly.yaml

```yaml
extends:
  - recommended # or: minimal, recommended-strict, spec

apis:
  my-api:
    root: ./openapi/openapi.yaml
    rules:
      no-ambiguous-paths: error # per-API override
    decorators:
      remove-x-internal: on # applies to this API only

rules:
  info-license: off
  operation-operationId: error
```

`extends` sets the base ruleset; later `rules`, `preprocessors`, and `decorators` in the same file override it.
Rule severities: `error` (fails validation), `warn` (reported, still valid), `off`.

### Configurable rules

When a governance requirement has no built-in rule, declare one under `rule/<name>` in `redocly.yaml`.
Use the `redocly-lint-rules` skill for that.
It picks the cheapest rung (built-in, configurable rule, or custom plugin), takes node types from `redocly inspect-node-types`, and verifies the rule against fixtures.

## Lint Markdown with recheck

`recheck <paths>` lints the Markdown files under the given paths for structure, prose, and Markdoc tag syntax.
The structure rules are the markdownlint rule set, and the prose rules cover banned terms, spelling, heading case, sentence length, and readability.
Presets go in the root `extends` and adjustments in the `recheck` block; the `lint` command ignores both:

```yaml
extends:
  - recommended
  - recheck/markdown # every markdownlint rule; also recheck/prose, recheck/markdoc, recheck/google, recheck/microsoft
recheck:
  excludes: [CHANGELOG.md]
  rules:
    recheck/line-length: off
    acme/no-via:
      severity: warn
      scope: sentence
      message: 'Use "through" instead of "via".'
      assertions:
        pattern: { ignoreCase: true, tokens: ['\bvia\b'] }
```

With no `redocly.yaml`, the command uses `recheck/markdown`.
With a `redocly.yaml` that has neither a preset nor a block, it checks nothing.
For a path that is an API description, or an alias from `apis`, the command lints the `description` fields of that API.
An existing file or folder wins over an alias with the same name.

Useful flags:

- `--fix` repairs the findings it can.
- `--rule=<name>` runs only the named rule.
- `--format=github-actions|json|sarif` sets the output format.
- `--max-problems=<n>` limits the number of problems in the report.
- `--generate-baseline` records existing errors in `.redocly.recheck-baseline.yaml`, so later runs fail only on new ones.
- `--readability` reports per-file scores instead of linting.

Silence one line with `<!-- recheck-disable-next-line <rule> -->` rather than turning the rule off.
The `recheck-lint` skill covers running it on touched files, and `recheck-config` covers tuning the block.

## Transform with decorators

Decorators rewrite the description at bundle time — `lint` checks the source as written; `bundle`, `build-docs`, `diff`, `push`, and `score` see the decorated output.
Built-ins include `remove-x-internal`, `filter-in` / `filter-out`, `info-override`, `remove-unused-components`, and the `*-description-override` family.
`join` and `merge` skip configured decorators and preprocessors.
Run `bundle` on each input first if it needs a transformation.

When no built-in does the transformation, write a custom plugin decorator the way the `redocly-lint-rules` skill writes a plugin rule:

1. Take the node types from `redocly inspect-node-types`.
2. Scope the visitor by nesting it under the parent type instead of walking the document by hand.
3. Change the node in the hook.
4. Prove the decorator with `redocly bundle` on a fixture that holds the shape and on one that does not.

## Apply overlays

`bundle` applies Overlay 1.0, 1.1, and 1.2 files to the bundled description, before decorators.
Pass `--overlay <file>` (repeatable, applied in order), or list the files under `overlays` in an `apis` entry, with paths relative to `redocly.yaml`.
`--overlay` replaces the configured list.
Action targets run against the bundled output, so check them against `redocly bundle <api>` without overlays.
A target that matches nothing changes nothing and isn't reported.
File `$ref`s in overlay values are relative to the overlay file and get bundled; decorators such as `remove-x-internal` see the overlay's changes.

Two `apis` entries with the same `root` and different `overlays` and `output` publish two versions of one API.

## Extend with custom plugins

When configurable rules and built-in decorators can't express the requirement, escalate to a [custom plugin](https://redocly.com/docs/cli/custom-plugins).
It is a JavaScript module that exports rules, decorators, preprocessors, or config, keyed by document format:

```js
export default function myPlugin() {
  return {
    id: 'my-plugin',
    rules: {
      oas3: {
        'operation-id-not-test': () => ({
          Operation(operation, { report, location }) {
            if (operation.operationId === 'test') {
              report({ message: 'operationId must not be "test".', location });
            }
          },
        }),
      },
    },
  };
}
```

Visitor keys are node types: confirm them with `redocly inspect-node-types <api>`.
A decorator has the same shape under a `decorators` key.
The `redocly-lint-rules` skill covers the visitor pattern for both: the hooks, the context, nested visitors for scope, and resolved versus raw children.
Register it in `redocly.yaml` (paths relative to the config file) and reference its rules as `<plugin-id>/<rule-name>`:

```yaml
plugins:
  - ./plugins/my-plugin.js
rules:
  my-plugin/operation-id-not-test: error
```

## Generate a TypeScript client

`generate-client <api> --output client.ts` turns an OpenAPI description into a typed client.
The client is one self-contained file with zero runtime dependencies (auth, retries, middleware, typed SSE, pagination included).
Configure it durably under a `client` block in `redocly.yaml` instead of flags:

```yaml
client:
  generators: [typescript, zod] # add-ons: tanstack-query, swr, mock, transformers; SDKs: python, go, php, java; or a plugin path
  outputMode: split
  pagination: # config-only, no CLI flag
    style: cursor
    cursorParam: after
    nextCursor: /page/endCursor
    items: /items
apis:
  my-api:
    root: ./openapi/openapi.yaml
    clientOutput: ./src/api/client.ts
```

With `apis.<name>.clientOutput` set, a bare `redocly generate-client` generates every opted-in API.
After a successful run, `--report <file>` also writes a JSON file.
It lists the operations of each API (`id`, `name`) and the warnings of the run, each with a stable `kind`.

`client.telemetry: on` (config-only) also writes a telemetry file that counts calls per operation and sends the counts once a minute.
It sends no request data, and `REDOCLY_SDK_TELEMETRY=off` or `DO_NOT_TRACK=1` turns sending off.
The `typescript` generator writes `<output>.telemetry.ts`; register it with `use(telemetry({ sdkName, sdkVersion, client }))`.
The `go`, `python`, and `php` generators write `telemetry.go`, `<module>_telemetry.py`, and `<output>.telemetry.php`.

An API's own `client` block replaces the top-level one wholesale — repeat the shared fields in it.
With `client.codeSamples: true`, the command also writes `<output>.code-samples.yaml`, an overlay that adds `x-codeSamples`.
Add it to the API's `overlays` (or pass `--overlay`) so that `bundle` puts the samples in the description.

## Work on a Redocly-hosted project

After `redocly login`, `project clone <organization>/<project>` clones a project that the Redocly platform hosts.
The clone uses Redocly CLI as its Git credential helper, so `git pull` and `git push` work without a token.
The platform rejects pushes to the default branch: push another branch, then open a pull request for it:

```bash
git push -u origin fix-typo
redocly project pr create --title "Fix a typo" --body-file - <<'BODY'
Fixes the install command in the quickstart.
BODY
```

The command prints the pull request URL.
The platform builds a preview in a few minutes.
`redocly project pr status` shows the state, the review decision, and the checks.
It also shows the preview URL after the platform deploys the preview.

## Test a live API

`respect` executes an [Arazzo](https://spec.openapis.org/arazzo/latest.html) description as a test suite against a running API, asserting real responses match the description.
Start from `generate-arazzo <openapi>` to scaffold the workflows, then refine the steps and success criteria by hand.
A step that leaves out `parameters` or `requestBody` takes them from the description's examples, or generates them from the schema.

Inputs that don't match a workflow's `inputs` schema produce a warning before the workflow runs, and the workflow still runs with the inputs as given.
Input values are checked against the same formats as `SCHEMA_CHECK`.
The schema check fails on a response property that the schema does not describe; `--allow-additional-properties` accepts such properties.

Add `--coverage` (experimental) to see, for every OpenAPI source description, how many of its operations, parameters, schema properties, and response codes the executed steps reached.
With `--verbose` as well, it shows the coverage of every operation in numbers and lists what no step covered in it.

## Compare API descriptions with diff

`diff <base> <revision>` (experimental) rates changes between two API descriptions as `major`, `minor`, or `patch`.
Each argument can be a file path, URL, `apis` alias, or Git revision (`origin/main:openapi.yaml`).
Git revision paths start at the repo root unless prefixed with `./`, and they resolve `$ref`s from the same revision.
An existing file or alias with the same name wins over a Git revision.

Without `redocly.yaml`, `diff` uses `diff-recommended`.
With a `redocly.yaml` that omits it from `extends`, no diff rules run and every change is `minor` or `patch`.
Add it to `extends` or pass `--extends=diff-recommended`:

```yaml
extends: [recommended, diff-recommended]
diff: # impacts: major, minor, patch, off; root-only (or oas3_0Diff, oas3_1Diff, oas3_2Diff, async3Diff); not under apis
  enum-values-added: minor
  schema-constraint-changed: off
```

`diff` applies the revision API's decorators to both descriptions, requires both to have the same spec type, and fails on revision errors or unresolved `$ref`s.
Diff rules cover only OpenAPI 3.x and AsyncAPI 3; for other types every change is `minor` or `patch`, so `diff` can't detect breaking changes there.
`diff` exits `1` on `major` changes by default; adjust with `--fail-on=major|minor|patch|none`, ignore rules with `--skip-rule=<rule>`, or verify `info.version` bumps with `--check-version`.
Formats: `--format=stylish|json|markdown|html|github-actions|next-version`, with `-o <file>` for every format except `github-actions`.
Pair `--format=next-version` with `--fail-on=none` in scripts so a `major` change doesn't stop the script.

## Workflow

1. Read `redocly.yaml` to learn the registered APIs, ruleset, and decorators.
2. Make the change — spec edit, rule config, or decorator.
3. Verify:
   - `redocly lint` exits `0` (or reports only warnings you expected).
   - After editing Markdown in a project with a `recheck` block or preset: `redocly recheck <files>` exits `0`.
   - After editing `redocly.yaml`: `redocly check-config` reports no problems.
   - After changing `$ref` structure or decorators: `redocly bundle -o /tmp/bundled.yaml` succeeds and the output contains what you intended.
   - Before merging an API edit: `redocly diff origin/main:./<api-file> <api-file>` (add `--extends=diff-recommended` if `redocly.yaml` omits it).

## Gotchas

- v2 is ESM-only: Node.js v22.13.0+.
- Use `bundle` for one multi-file API and `join` for separate APIs.
  For two descriptions of the same API, `redocly merge application.json tests.yaml -o openapi.yaml` keeps the first file's schemas and operation IDs and adds documentation, examples, and responses from the second.
  The OpenAPI major and minor versions must match.
- `respect` currently covers only synchronous HTTP flow.
- A `respect` step that lists any `parameters` takes no parameters from the API description; list every required one.
- An `in: querystring` parameter of a `respect` step needs `arazzo: 1.1.0` and sets the whole query string; it cannot be combined with `in: query` parameters.
- `respect` evaluates an Arazzo 1.1.0 Selector Object (`context`, `selector`, `type`) in `outputs`, parameter values, request body payloads, and replacement values.
  It supports the `jsonpath` and `jsonpointer` types only.
  A `jsonpath` selector with a filter, a wildcard, or a slice gives a list, so read one item with a JSON Pointer such as `$steps.<stepId>.outputs.<name>#/0`.
- A `jsonpath` criterion of a `respect` step can query its `context` value the same way as a selector.
  It does so when the condition starts with a member name, as in `$.items[?(@.id == 1)]`.
  Any other condition tests the `context` value itself.
  So filter the items of a list with `$[*][?(@.id == 1)]` in a criterion and with `$[?(@.id == 1)]` in a selector.
  In an Arazzo 1.1.0 description, `type: { type: jsonpath, version: rfc9535 }` makes every condition of the criterion query the `context` value as a selector does.
- File paths in a `$ref`, in `extends`, in `externalValue`, and in the `url` of an Arazzo source description are case-sensitive on every operating system.
  For example, `$ref: ./Pet.yaml` fails for a file named `pet.yaml` on macOS and Windows too.
  The CLI does not use `Redocly.yaml` as the configuration file, and a warning says to rename it.
- Any `redocly.yaml` in the working directory configures every command — a stray one changes lint results silently.
- `--extends` on the command line sets the base ruleset for that run; useful for a quick `--extends=spec` conformance check.
- `bundle` takes a URL: `redocly bundle https://example.com/openapi.yaml -o openapi.yaml` fetches a remote description and its `$ref`s into one local file, with no `curl`.
  It also fetches `externalValue` URLs and writes no output when one is unreachable; add `--force` to write it anyway.
- The client that `generate-client` writes compiles with any TypeScript version, including 7.

## Resources

- [Command reference](https://redocly.com/docs/cli/commands)
- [Built-in rules](https://redocly.com/docs/cli/rules)
- [Diff rules](https://redocly.com/docs/cli/rules/diff-rules)
- [Decorators](https://redocly.com/docs/cli/decorators)
- [Configuration](https://redocly.com/docs/cli/configuration)
- [Markdown and prose linting](https://redocly.com/docs/cli/recheck)

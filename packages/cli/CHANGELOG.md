# @redocly/cli

## 2.100.0

### Minor Changes

- Added the `no-dependsOn-cycles` rule for Arazzo descriptions.
  The rule reports workflows and steps that depend on each other and can never run.
  Existing descriptions with such cycles fail `lint`, and Respect doesn't run them.
- Added the `no-endless-workflow-calls` rule for Arazzo descriptions.
  The rule reports workflows whose first steps call each other, because no step can ever complete.
  Respect doesn't run a description with such workflows.
- Removed support for the deprecated `theme` option in the `apis` and `env` sections of `redocly.yaml`.

  **Warning:** `check-config` now fails when one of these sections contains `theme`.
  Move the options under `theme` one level up.

### Patch Changes

- Fixed an issue where `bundle` gave an invalid name, such as `#orderId`, to a component that a `$ref` referenced by its `$anchor`.
  Fixed an issue where the `no-unused-components` rule reported, and `bundle --remove-unused-components` removed, a component that a `$ref` used by its `$anchor`.
- Fixed an issue where the `spec-step-dependsOn-defined` rule reported a step behind a `$ref` as not defined.
  The rule names the workflow in the message about a step that is not defined in it.
- Fixed an issue where the count of problems hidden by `--max-problems` included ignored problems.
- Reverted the fix of 2.99.0 for a schema with a `$dynamicAnchor` in Respect and the `drift` command.

  **Warning:** A run of Respect or `drift` fails with `resolves to more than one schema` when several `$ref`s point to a schema with a `$dynamicAnchor`, or when two schemas hold a `$dynamicAnchor` with the same name.
  To keep the run working, replace the `$dynamicRef` with a `$ref`, and remove the `$dynamicAnchor`.

- Fixed an issue where an inserted value with a quote made a JSON Lines request body invalid in Respect.
  If you escaped such values by hand, such as `a\"b`, remove the escapes.
- Fixed an issue where Respect sent a JSON request body written as text in a step, such as `{"id": {$inputs.id}}`, as a JSON string.
- Fixed an issue where `bundle --dereferenced` repeated the `$id` and the `$anchor` of a schema in every copy of the schema.

  **Warning:** `bundle --dereferenced` no longer writes the `$id` and the `$anchor` of schemas.

- Fixed an issue where `split` stopped with an error on a schema that has a `discriminator` but no `properties`.
- Fixed an issue where the `lint` command didn't check the references to an Arazzo source description without a `type`.
- Updated @redocly/openapi-core to v2.100.0.
- Updated @redocly/platform-integration to v2.100.0.
- Updated redoc to v3.5.0.
- Updated @redocly/respect-core to v2.100.0.

## 2.99.0

### Minor Changes

- Added the `--lint-config` option to the `generate-client` command to set the severity of problems in the configuration file.
- Added support for the URL or the file path of an API description as a key in the `--server` option of the `respect` command.
  Such an override applies to the API description in every Arazzo file of the run, also when a called workflow is in a file that names the API differently.
  Added a warning for a `--server` override that matches no API description.

### Patch Changes

- Fixed an issue where Respect rejected an Arazzo description when its URL or file name didn't end with `.yaml`, `.yml`, or `.json`, such as a URL with a query string.
- Fixed an issue where the `lint` command failed when the configuration had only `arazzo1_1Rules`.
  Corrected the error message about plugin rules to name the `arazzo1` key instead of `arazzo`.
- Fixed an issue where Respect and the `drift` command failed on a schema with an `$id`, an `$anchor`, or a `$dynamicAnchor` when several `$ref`s pointed to it.
- Fixed an issue where Respect didn't find the operation of an `operationPath` with percent-encoded characters, such as `%7BorderId%7D` for `{orderId}`.
- Fixed an issue where Respect ran out of memory when workflows called each other without end.
  A step that calls a workflow counts towards `--max-steps`, so such a run ends at the limit.

  **Warning:** A run with steps that call workflows reaches the limit sooner.
  If a run fails with `Max steps (2000) reached`, raise the limit with `--max-steps`.

- Fixed an issue where the `generate-arazzo` command wrote an `operationPath` that Respect could not resolve for an operation without an `operationId` when its path had several segments.
- Fixed an issue where the `generate-client` command failed when the `generators` list had a custom generator and the built-in generator of the same name.
- Improved the `generate-client` command's errors for an invalid API description to display each problem's location and code frame, as the `lint` command does.
- Fixed an issue where the `generate-client` command didn't find custom generators in packages installed in the project or at paths without a leading `./`.

  **Warning:** The command fails with the `No "exports" main defined` error for a generator package whose `exports` field has conditions, but no `default` or `require` condition.
  To fix the error, add a `default` condition to the `exports` field, or list the generator by the path of its file.

- Fixed an issue where the `generate-client` command overwrote a file of one API with a different file of another API in the same folder.

  **Warning:** Such a run fails with the `Two APIs write to the same path` error.
  To fix the error, set the `clientOutput` of one API to another folder.

- Removed the `typescript` peer dependency of `@redocly/client-generator`: the `--setup` option of the `generate-client` command no longer needs the `typescript` package.
  A `--setup` file with a syntax error fails with a message that names the position of the error.
- Fixed an issue where the `generate-client` command left the files of some APIs on disk when another API of the same run failed.
- Fixed an issue where the usage data of the `introspect-mcp` command could include the values of the `--header` and `--command` options.
- Fixed an issue where the `join` command repeated the file path in the error message about an unsupported or a different OpenAPI version.
- Fixed an issue where Respect removed the workflow inputs that the inputs schema declares inside `allOf`, `anyOf`, `oneOf`, `if`, `then`, `else`, `dependentSchemas`, or `additionalProperties`, so steps ran without these values.
- Fixed an issue where Respect treated a criterion of a type that it doesn't support, such as `jsonpointer`, as passed.
  The same applies to the criteria of success and failure actions.

  **Warning:** A step with such a criterion fails. Use the `simple`, `regex`, or `jsonpath` type instead.

- Fixed an issue where Respect printed the `format: password` values that a schema declares in `patternProperties`, `additionalProperties`, or `prefixItems`.
- Fixed an issue where Respect ignored the `successActions` and `failureActions` of a workflow in the steps that define their own `onSuccess` or `onFailure`.
  An action of the step overrides the workflow action with the same name, and the other workflow actions apply after the actions of the step.

  **Warning:** A workflow action can run for a step where it was ignored before, and change which steps run next.
  To keep the previous flow, add an action with the same name to the step.

- Fixed an issue where Respect passed every environment variable to a workflow with an `env` input that names no variables, such as `env: { type: string }`, and ignored the `env` value from `--input`.

  **Warning:** An `env` input with only `type: object` gets no environment variables. List the variables that the workflow reads in its `properties`.

- Fixed an issue where the `lint` command reported an Arazzo source description without a `type`, and Respect didn't load it.
- Fixed missing commands and wrong rule keys in the `redocly-cli` and `redocly-lint-rules` agent skills.
- Updated @redocly/client-generator to v0.13.0.
- Updated @redocly/openapi-core to v2.99.0.
- Updated @redocly/platform-integration to v2.99.0.
- Updated redoc to v3.4.2.
- Updated @redocly/respect-core to v2.99.0.
- Fixed an issue where a step failed without sending a request when the `url` of its `x-operation` used `$inputs`.

## 2.98.0

### Minor Changes

- Added the inputs and outputs of each workflow, and the outputs of each step that defines them, to the JSON logs of the `respect` command.
- Updated the `skills` command to install the entire skill folder of a Redocly skill, with the extra files that the skill has, such as references.

### Patch Changes

- Updated the `redocly-cli` agent skill installed by the `skills` command to cover the experimental `diff` command.
- Fixed an issue where Respect couldn't load an Arazzo source description by its URL, or by a relative path from an Arazzo description loaded from a URL.
- Fixed an issue where an Arazzo description loaded from a URL could make Respect send any local file with `$file()`.

  **Warning:** In an Arazzo description loaded from a URL, a step that uses `$file()` fails.
  To send a file, run a local copy of the description.

- Updated @redocly/openapi-core to v2.98.0.
- Updated @redocly/platform-integration to v2.98.0.
- Updated @redocly/respect-core to v2.98.0.

## 2.97.0

### Minor Changes

- Relative file paths in a config file included with `$ref` are now resolved from that file instead of from the root `redocly.yaml`.

  **Warning:** If a config file included with `$ref` is in another folder than the root `redocly.yaml`, rewrite its paths relative to that file.

### Patch Changes

- Fixed an issue where the `push` and `push-status` commands displayed a JSON parse error instead of the HTTP status when Reunite answered with an error page that is not JSON, such as a `502 Bad Gateway` page.
- Updated @redocly/openapi-core to v2.97.0.
- Updated @redocly/platform-integration to v2.97.0.

## 2.96.0

### Minor Changes

- Added support for gRPC descriptions (`.proto` files) to the `build-docs` command.
  Without `--title`, the title of a gRPC or GraphQL page now comes from `info.title` in the `grpc` or `graphql` options.
- Added checks to the `spec-no-invalid-parameter-combinations` rule for header names that aren't valid HTTP field names and for `allowReserved` where it has no effect.

### Patch Changes

- Fixed an issue where the `drift` and `proxy` commands didn't check a request or response body against its schema when the OpenAPI description declared the media type with a parameter, such as `application/json; charset=utf-8`.
  For these media types, `drift --coverage` also didn't count the schema properties of the body as covered.
- Fixed an issue where a GraphQL schema was read as YAML when its URL had a query, for example `schema.graphql?ref=main`.
- Fixed an issue where Respect displayed password values in the messages of failed checks, such as the part of the response body that a failed schema check quotes.
- Fixed an issue where Respect failed the content-type check when the OpenAPI description declared a media type with a parameter, such as `application/json; charset=utf-8`.
  For these media types, Respect also skipped the schema check, didn't mask password fields, and left the schema properties out of `--coverage`.
- Fixed an issue where `bundle` kept the URI of a security scheme in a security requirement of an OpenAPI 3.2 description unchanged, so the URI did not point to the scheme in the bundled file, and `--remove-unused-components` removed the scheme.
  `bundle` replaces the URI with the name of the bundled security scheme.
- Fixed an issue where the `security-defined`, `security-scopes-defined`, and `no-unused-components` rules did not resolve a security requirement that names a security scheme by its URI in OpenAPI 3.2 descriptions.
  The `security-defined` rule reports a URI that does not resolve, `security-scopes-defined` checks the scopes of the scheme that the URI points to, and `no-unused-components` treats that scheme as used.
- Updated @redocly/client-generator to v0.12.8.
- Updated @redocly/openapi-core to v2.96.0.
- Updated @redocly/platform-integration to v2.96.0.
- Updated @redocly/respect-core to v2.96.0.
- Fixed an issue where the `zod` module of the `generate-client` command did not pass `tsc` for long chains of references or large cycles.
  Each reference now has the type of the TypeScript client, so the `zod` generator also selects the `typescript` generator and writes the client.
  With `--date-type Date`, `z.infer` gives `Date` for a date in a referenced schema, while the schema parses the string.
- Changed the `zod` generator of the `generate-client` command.
  A schema that refers only to itself in a property keeps its full type, so `z.infer` matches the generated client type.

## 2.95.1

### Patch Changes

- Fixed an issue where the `preview` command of the standalone binary failed to start.
- Fixed an issue where Respect lost values in `application/x-www-form-urlencoded` request bodies.
  All values of a repeated name in a string payload are sent, an array field is sent once per item instead of comma-joined, and a nested object is sent as JSON instead of `[object Object]`.
- Fixed an issue where Respect sent a JSON request body as `[object Object]` when the request content type had a parameter, such as `application/json; charset=utf-8`.
  With such content types, Respect also sent `multipart/form-data` files as text, split `application/x-www-form-urlencoded` input values at `&`, and didn't mask passwords in the `--verbose` output.
- Updated @redocly/client-generator to v0.12.7.
- Updated @redocly/openapi-core to v2.95.1.
- Updated @redocly/platform-integration to v2.95.1.
- Updated @redocly/respect-core to v2.95.1.
- Improved the `zod` generator of the `generate-client` command to report only the failing fields of the matching member when a discriminated union fails validation.

## 2.95.0

### Minor Changes

- Updated Redocly CLI to treat `$ref` file paths as case-sensitive on every operating system, as Linux does.
  The same applies to the paths in `extends`, in `externalValue`, and in the `url` of an Arazzo source description.

  **Warning:** A path whose letter case differs from the name on disk no longer resolves on macOS and Windows, and the message displays the name to use.
  A configuration file named in another letter case, such as `Redocly.yaml`, is ignored with a warning.
  Check the letter case of these paths, and name the configuration file `redocly.yaml`.

### Patch Changes

- Updated @redocly/openapi-core to v2.95.0.

## 2.94.1

### Patch Changes

- Updated redoc to v3.4.1.
- Fixed an issue where the response schema check in Respect left out some errors or failed with a `Cannot read properties of null` error.
  Updated the response schema and header checks to print each message once and to shorten a failing value that takes many lines.
- Updated @redocly/client-generator to v0.12.5.
- Updated @redocly/respect-core to v2.94.1.
- Fixed the `zod` generator of the `generate-client` command.
  The generated module passes `tsc` when a schema refers to itself, directly or through other schemas.
  In such a schema, the property that closes the cycle is inferred as `unknown`, so `z.infer` of the schema does not match the generated client type.

## 2.94.0

### Patch Changes

- Fixed an issue where two processes that refreshed the same login at once could both end the session, so the user had to log in again.
  Processes that share the credentials file refresh the token one at a time.
- Fixed an issue where a session check that could not reach Redocly still refreshed the access token.
  The token is refreshed only when Redocly rejects it.
- Fixed an issue where the `struct` rule did not check the `x-tagGroups` extension in OpenAPI 3.1 and 3.2 descriptions.
- Fixed an issue where the `drift` and `proxy` commands skipped the `schema-consistency` rule with the `compare is not a function` warning when a schema used `formatMinimum` or another format comparison keyword.
  These keywords are ignored because they are not part of JSON Schema.
- Fixed an issue where the `drift` and `proxy` commands reported `Schema compilation failed` for an OpenAPI 3.0 description that used a boolean `exclusiveMinimum` or `exclusiveMaximum`.
  The commands check the schemas of an OpenAPI 3.0 description as JSON Schema draft 4, as the lint rules and Respect do.
  An OpenAPI 3.0 description that uses the numeric `exclusiveMinimum` or `exclusiveMaximum` of OpenAPI 3.1 fails the schema check: use the boolean form, or change the description to OpenAPI 3.1.
- Fixed an issue where the `drift` and `proxy` commands reported `Schema compilation failed` instead of checking the value when a schema had a mistake in a keyword that the check does not use, such as `examples` written as a map.
- Fixed an issue where the `drift` and `proxy` commands printed an `unknown format ... ignored in schema` line for every schema with a format that the schema check does not know, such as `ulid`.
- Fixed an issue where the `drift` and `proxy` commands reported a URL on `localhost` or a private host as not matching the `url` format.
  The format accepts any URL with a host, as the lint rules and Respect do.
- Fixed an issue where `getPlatformUrl`, and with it the `login`, `project`, and `scorecard-classic` commands, ignored `scorecardClassic.fromProjectUrl`, so a project outside the US region resolved to the US platform.
  `scorecard-classic` also logs in to the platform of the `--project-url` project when no `residency` is configured.
- Fixed an issue where fetching a remote scorecard or its plugins could wait without limit when Redocly did not answer.
  A plugins download that does not finish in 30 seconds is skipped, and the scorecard runs without the plugins.
- Updated @redocly/openapi-core to v2.94.0.
- Updated @redocly/platform-integration to v2.94.0.

## 2.93.0

### Minor Changes

- Added the `--allow-additional-properties` option to the `respect` command, and the `allowAdditionalProperties` option to the `run` function of `@redocly/respect-core`.
  With the option, the schema check accepts response properties that the schema doesn't describe.

### Patch Changes

- Fixed an issue where the `stats` command counted an API description with a `$ref` that didn't resolve, leaving out the target of that `$ref`.
  The command fails with an error that shows each such `$ref`.
- Changed the order in which the `generate-client` command lists the operations of one path.
  The operations follow the order of the Path Item fields: `get`, `put`, `post`, `delete`, `options`, `head`, `patch`.
- Fixed an issue where `lint` and `bundle` followed the `$ref`s inside an `example` or `externalValue` file, and could send requests to an API without end.
- Fixed an issue where the `login` and `scorecard-classic` commands with the `--verbose` option printed `undefined` instead of the reason why the login failed.
- Fixed an issue where the `generate-client` command did not follow a `$ref` to a response, a parameter, or a request body in `components` that itself was a `$ref` to another one.
- Fixed an issue where the rules that check examples and the `schema` assertion failed with `compare is not a function` on keywords such as `formatMinimum`.
  The rules and the assertion ignore these keywords, as Respect does.
- Fixed an issue where the rules that check examples and the `schema` assertion reported a `url` value on `localhost` or a private host as invalid.
- Fixed an issue where the `generate-client` command generated a type that does not exist for a `$ref` to a part of a schema, such as `#/components/schemas/Order/properties/customerName`.
- Fixed an issue where the `generate-client` command left out a `trace` operation, a `query` operation, or an operation in `additionalOperations` without a warning.
- Fixed an issue where the `push` and `push-status` commands sometimes failed with a `fetch failed` network error.
- Fixed an issue where the `generate-client` command failed when a `const` or an `enum` held an object or an array.
- Fixed an issue where the Respect response schema check failed with `Ajv error` for OpenAPI 3.0 descriptions that used a boolean `exclusiveMinimum` or `exclusiveMaximum`.
  If an OpenAPI 3.0 description uses the numeric form of these keywords, use the boolean form or update the description to OpenAPI 3.1.
- Fixed an issue where the `generate-client` command failed with the `Cannot resolve $ref` error on a percent-encoded `$ref`.
- Fixed an issue where the `generate-client` command failed on a schema with `const: null`.
  The generated client uses the `null` type for such a schema.
- Updated @redocly/client-generator to v0.12.3.
- Updated @redocly/openapi-core to v2.93.0.
- Updated @redocly/platform-integration to v2.93.0.
- Updated @redocly/respect-core to v2.93.0.
- Added a warning to the `generate-client` command for a schema outside `components.schemas` that contains itself.

## 2.92.0

### Minor Changes

- Added authentication of the `push` and `push-status` commands in GitHub Actions without an API key, using the GitHub OIDC token of the workflow.
- Added support for a `redocly login` session in the `push` and `push-status` commands.

### Patch Changes

- Fixed an issue where Respect left `multipart/form-data` request bodies out of its HAR output.
  `drift` reported "Missing required request body" for multipart uploads.
  The HAR records the form fields as `postData.params`, a file by its name and type, and `drift` reads them as the request body.
- Fixed the `semantic-line-breaks` assertion in `recheck` rules so that it skips front matter: it no longer reports a front matter value with two sentences, and `--fix` no longer splits the value into lines that are not valid YAML.
- Fixed an issue where the response schema check in Respect failed with `type must be string` for a binary response body.
  For example, the check failed on an `image/png` image described with `type: string` and `format: binary`.
- Fixed an issue where Respect did not mask a secret in the request URL when the secret contained `*`, or a space together with `!`, `'`, `(`, or `)`.
- Fixed the encoding of parameter values in Respect.
  Path parameter values are percent-encoded, and `allowReserved` from the OpenAPI description applies to the values that a step sets.
  `x-allowReserved` of a reusable parameter is no longer ignored.
- Updated @redocly/openapi-core to v2.92.0.
- Updated @redocly/platform-integration to v2.92.0.
- Updated @redocly/recheck to v2.92.0.
- Updated @redocly/respect-core to v2.92.0.

## 2.91.0

### Minor Changes

- Added a check to the `spec-step-action-asyncapi` rule: it reports a step of an Arazzo 1.1 description that calls an AsyncAPI operation by `operationId` and has no `action` field.
- Updated the `spec-step-correlationId-receive` rule to report a `correlationId` in an Arazzo 1.1 step that calls an OpenAPI operation or runs a workflow.
- Added the `spec-step-action-asyncapi` rule for Arazzo 1.1.0 descriptions.
  The rule reports the `action` field of a step that calls an OpenAPI operation or runs a workflow, because the field applies only to AsyncAPI steps.
- Added the `spec-step-channelPath-asyncapi` rule for Arazzo 1.1.0 descriptions.
  The rule reports a step whose `channelPath` references a source description that is not an AsyncAPI description.
- Added the `step-dependsOn-unique` rule for Arazzo 1.1.0 descriptions.
  The rule reports a step whose `dependsOn` list has the same value more than once.
- Added an experimental `--coverage` option to the `respect` command, which displays how much of each OpenAPI source description the executed steps covered.
  Use it with `--verbose` to list what no step covered, or with `--json-output` to save the coverage in the JSON logs.
- Added `format` validation to the workflow inputs check in Respect.
  An input that does not match its `format`, such as `format: date`, produces a warning, and the workflow still runs.

### Patch Changes

- Fixed an issue where the `spec-step-correlationId-receive` rule reported a `correlationId` in an Arazzo 1.0 step that the `struct` rule already reported.
- Fixed an issue where the `struct` rule did not report a step of an Arazzo 1.1 description that had an empty `dependsOn` list.
- Fixed an issue where the `drift` command failed with `--coverage` when the schemas of the API description referenced each other.
- Fixed an issue where an empty pattern in a rule's `appliesTo`, `excludes`, or `exceptions` stopped the `recheck` command or turned the rule off instead of giving a configuration error.
- Fixed an issue where the `recheck` command accepted an invalid value in a rule under `recheck.apiDescriptions.rules` instead of giving a configuration error.
- Made the `recheck` command faster on projects with many Markdown files.
- Fixed an issue where the response schema check in Respect failed with the `compare is not a function` error when the schema used `formatMinimum` or another format comparison keyword.
  Respect ignores these keywords because they are not part of JSON Schema.
- Fixed an issue where the `respect` command failed with `Invalid count value: -Infinity` when you ran it without a file.
- Fixed an issue where Respect cut off `--input` and `--server` values, and values in a `Cookie` header parameter, at the second `=` character, such as the padding of a base64 token.
- Updated @redocly/openapi-core to v2.91.0.
- Updated @redocly/platform-integration to v2.91.0.
- Updated @redocly/recheck to v2.91.0.
- Updated @redocly/respect-core to v2.91.0.

## 2.90.0

### Minor Changes

- Added the `spec-step-correlationId-receive` rule for Arazzo 1.1.0 descriptions.
  The rule reports a step that has a `correlationId` without `action: receive`.
- Added the `ignoreCase` and `ignoreSeparators` options to the `component-name-unique` rule.
  **Warning:** By default, the rule reports names that differ only in the `-`, `_`, and `.` characters, such as `menu-item` and `menu_item`, so descriptions that passed before may fail. To compare the names exactly, set `ignoreSeparators` to `[]`.
- Added the `no-message-expression-without-asyncapi` rule for Arazzo 1.1.0 descriptions.
  The rule reports a `$message` runtime expression in a step that calls an OpenAPI operation or a workflow.
  Only a step that calls an AsyncAPI operation receives a message.
  The `recommended` ruleset reports it as an error.
- Added the `request-contains-parameter` rule, which requires OpenAPI operations to define the specified parameters.
- Changed the `zod` generator of the `generate-client` command to generate zod 4 schemas only.

  **Note:** Update zod to version 4.6.6 or later.

### Patch Changes

- Fixed an issue where the `struct` rule did not report a `$self` field of an Arazzo 1.1 description that contained a fragment identifier.
- Fixed an issue where the `spec-sourceDescriptions-defined` rule did not report an `operationPath` or a `channelPath` of an Arazzo step that didn't reference a source description.
  For example, `channelPath: orderReady`.
- Fixed an issue where the experimental `score` command scored an API description with a `$ref` that didn't resolve, leaving out the target of that `$ref`.
  The command now fails with an error that names each such `$ref`.
- Fixed an issue where the `recheck` command did not lint a `description` next to a `$ref`.
- Fixed an issue where the `component-name-unique` rule reported schemas as not unique when a `$ref` in the root document pointed to them, such as schemas under `$defs` and `definitions`.
- Fixed an issue where the experimental `score` command ignored the keys next to a `$ref` in OpenAPI 3.0 descriptions.
- Fixed an issue where the `struct` rule did not report a `$self` field of an OpenAPI 3.2 description that contained a fragment identifier.
- Updated @redocly/client-generator to v0.12.0.
- Updated @redocly/openapi-core to v2.90.0.
- Updated @redocly/platform-integration to v2.90.0.

## 2.89.0

### Minor Changes

- Added the `spec-no-invalid-jsonpath-expressions` rule for Arazzo descriptions.
  It reports a JSONPath expression that does not follow the RFC 9535 syntax in the `condition` of a criterion, in the `selector` of a selector object, and in the `target` of a payload replacement.
- Added the `spec-reusableObject-reference-defined` rule for Arazzo descriptions.
  The rule reports a Reusable Object whose `reference` does not link to a parameter, a success action, or a failure action defined in `components`.
- Removed support for Node.js 20, which reached end-of-life on April 30, 2026.
  Update to Node.js 22.13.0 or higher.
- Made the `api` argument required in the `build-docs`, `stats`, `score`, and `scorecard-classic` commands.

  **Warning:** These commands now fail without the argument. Pass an API alias or path, for example `redocly build-docs <api>`.

- Updated the `skills` command to also install the other Redocly agent skills from `redocly.com`.

### Patch Changes

- Fixed an issue where the `struct` rule did not report a step of an Arazzo 1.1 description that had a `channelPath` and no `action`.
- Fixed an issue where the `struct` and `spec-no-invalid-runtime-expressions` rules did not check a Selector Object used as the `payload` of a request body in Arazzo 1.1 descriptions.
- Fixed an issue where the `spec-step-operationId-resolved` rule did not report a step of an Arazzo description whose `operationId` was not defined in a source description with the `asyncapi` type.
  To check that, `lint` loads the AsyncAPI source descriptions of an Arazzo description.
- Improved the error of the experimental `generate-client` command for an `--output` path that does not end in `.ts`.
  The message says that the `python`, `go`, `php`, and `java` generators write a file with their own extension beside that path.
- Fixed an issue where commands failed with `An unexpected error occurred` and a stack trace for a repeated or dotted `--config` option.
  For example, `--config.rules.struct=off`.
- Fixed an issue where the `join` command printed the problems of an API description to stdout instead of stderr.
- Fixed an issue where Respect could not resolve a Reusable Object that referenced a component whose name contains a dot, such as `$components.parameters.page.size`.
- Updated @redocly/client-generator to v0.11.0.
- Updated @redocly/openapi-core to v2.89.0.
- Updated @redocly/platform-integration to v2.89.0.
- Updated @redocly/recheck to v2.89.0.
- Updated @redocly/respect-core to v2.89.0.

## 2.88.0

### Minor Changes

- Changed the severity of the `no-step-requestBody-with-workflowId` rule for Arazzo in the `recommended` ruleset from `warn` to `error`.
  The `lint` command fails on a step that uses `workflowId` together with `requestBody`, because the request body is not passed to the workflow.
  To keep the warning, set `no-step-requestBody-with-workflowId: warn` in the `rules` of your `redocly.yaml`.
- Changed the severity of the `outputs-defined` rule for Arazzo in the `recommended` ruleset from `warn` to `error`.
  The `lint` command fails on a runtime expression that references a step, a workflow, or an output that is not defined, such as `$steps.missing.outputs.id`.
  To keep the warning, set `outputs-defined: warn` in the `rules` of your `redocly.yaml`.
- Added the option to pass several API descriptions to the experimental `score` command, and the `ndjson` format, which prints a JSON line for each description as soon as it is scored.

### Patch Changes

- Fixed an issue where the `no-illogical-composition-keywords` rule did not report a single-schema `allOf` that referenced a schema with a `discriminator` without declaring a subtype of it.
- Fixed an issue where the experimental `score` command stopped with an error on a schema property that is a boolean schema, such as `metadata: true`.
- Fixed an issue where the `bundle` command failed with `Maximum call stack size exceeded` on a circular `$ref`, for example, in a specification extension or an `example`.
- Fixed an issue where the `recheck/ul-indent` rule reported a list that was aligned with the content of an indented Markdoc tag.
- Fixed an issue where the `go` client of the `generate-client` command failed to compile when a path parameter shared its name with a variable in the generated method, such as `query` or `err`.
- Fixed an issue where the `go` client of the `generate-client` command failed to compile when a path parameter shared its name with a package or a type the generated method uses, such as `url`, `strconv`, or `string`.
- Fixed an issue where the experimental `score` command didn't finish on API descriptions with thousands of operations.
- Fixed an issue where the `spec-step-operationId-resolved` rule did not report a step with a plain `operationId` in an Arazzo description that defined several non-`arazzo` source descriptions.
  Use the `$sourceDescriptions.<name>.<operationId>` form in such a description.
- Fixed an issue where the `outputs-defined` rule did not check the `context` of a criterion for references to a step, a workflow, or an output that is not defined.
- Fixed an issue where `lint` reported an output whose name contains a dot, such as `order.status`, as not defined, and `respect` failed to read its value.
- Fixed an issue where `lint` and `respect` reported a defined output as not defined when punctuation followed the reference, such as `$steps.create.outputs.id)` or `$steps.create.outputs.id==1`.
- Fixed an issue where the `<operation>Pages()` and `<operation>Items()` methods of the `php` client generated by the `generate-client` command sent requests without the path parameter values.
- Fixed an issue where the `php` client of the `generate-client` command sent the wrong value for a path or query parameter that shared its name with a variable in the generated method, such as `op`, `query`, or `base`.
- Fixed an issue where the `php` client of the `generate-client` command failed to load when a parameter or a schema property was named `this`.
- Fixed an issue where the experimental `score` command counted constraint keywords instead of the schema properties that have a constraint, so a `constraint` recommendation could have a `count` of `0`.
- Fixed an issue where the `python` client of the `generate-client` command sent the wrong value for a path or query parameter that shared its name with a variable in the generated method, such as `op`, `params`, or `url`.
- Fixed an issue where a method of the `python` client of the `generate-client` command failed when a path or query parameter shared its name with a function or a builtin type the method uses, such as `send`, `encode`, or `str`.
  A parameter with one of these names takes a `_2` suffix in every method, for example `send_2`.
- Fixed an issue where the `python` code samples and docs of the `generate-client` command passed a parameter by its original name after the generated method had renamed the argument, for example `body=` instead of `body_2=` for a path parameter named `body`.
- Fixed an issue where the experimental `score` command ignored a `description` next to a parameter `$ref`, and the keywords next to a schema property `$ref`, in OpenAPI 3.1 and 3.2 descriptions.
- Fixed an issue where Respect sent every `$file()` upload in a `multipart/form-data` request body as `application/octet-stream`, so APIs that check the part's content type rejected the file.
  The file's content type is taken from its extension.
- Fixed an issue where Respect did not mask a response header described with `format: password`.
- Fixed an issue where Respect did not mask a `format: password` value nested under `allOf`, `anyOf`, `oneOf` or array `items`.
- Fixed an issue where recommendations from the experimental `score` command counted a shared property, parameter, request body, or response once for each operation, and where the `constraint` count missed properties without a constraint.
- Fixed an issue where commands processed the API descriptions that a glob matches in no fixed order. They are now sorted by path.
- Updated @redocly/client-generator to v0.10.11.
- Updated @redocly/openapi-core to v2.88.0.
- Updated @redocly/recheck to v2.88.0.
- Updated redoc to v3.3.0.
- Updated @redocly/respect-core to v2.88.0.

## 2.87.0

### Minor Changes

- Added the `spec-no-invalid-additionalOperations` rule, which reports an entry in the `additionalOperations` map of an OpenAPI 3.2 path item for a method that has its own field, such as `GET`.
- Added the `spec-no-invalid-parameter-combinations` rule for OpenAPI 3.x descriptions.
  The rule reports a path parameter without `required: true` or with `{` or `}` in its name, and a parameter or a header that uses `schema` together with `content`, or `example` together with `examples`.
- Added the `spec-no-invalid-xml-combinations` rule, which reports an XML Object of an OpenAPI 3.2 description that has the `nodeType` field together with the deprecated `attribute` or `wrapped` field.
- Added two checks to the `spec-querystring-parameters` rule: it reports a parameter with `in: querystring` that has no `content` field, or that has the `schema`, `style`, `explode`, or `allowReserved` field.

### Patch Changes

- Fixed an issue where the `struct` rule did not report an `arazzo` field that was not a version number of the Arazzo specification, such as `1.0.x`.
- Fixed an issue where the experimental `score` command ignored the settings of an API in `apis`, such as its decorators.
- Fixed an issue where the `score`, `stats`, `inspect-node-types`, `join`, and `split` commands displayed an unexpected error with a stack trace instead of a parse error when an API description had invalid YAML.
- Fixed an issue where a digest security scheme ignored the order of `x-security` entries.
  The scheme overrode the `Authorization` header set by a later entry, and its first request sent the `Authorization` header set by an earlier entry or by a parameter.
- Fixed an issue where the `struct` rule did not report the `allowReserved` and `allowEmptyValue` fields in a Header Object of an OpenAPI 3.x description.
  The OpenAPI specification does not allow these fields in a Header Object.
- Fixed an issue where the `join` command with the `--prefix-components-with-info-prop` option reported false component conflicts.
- Fixed an issue where `lint` reported the boolean schemas `true` and `false` in OpenAPI 3.1 and 3.2 descriptions as invalid.
- Fixed an issue where `lint` reported the `cookie` value of a parameter's `style` field in OpenAPI 3.2 descriptions as invalid.
- Fixed an issue where the `struct` rule did not report an `openapi` field that was not a version number of the OpenAPI specification, such as `3.1.x`.
- Fixed an issue where the `remove-x-internal` decorator left security requirements that used a removed security scheme.
- Fixed an issue where the `security-defined` rule reported a security requirement that names a security scheme by its URI in OpenAPI 3.2 descriptions.
- Fixed an issue where the `spec-querystring-parameters` rule did not report a second `in: querystring` parameter of an operation when one of the two was a `$ref`.
- Updated @redocly/openapi-core to v2.87.0.
- Updated @redocly/platform-integration to v2.87.0.
- Updated @redocly/respect-core to v2.87.0.
- Fixed an issue where Respect failed with `r.trim is not a function` when a bearer, OAuth2, or OpenID Connect token in `x-security` was written as a number.

## 2.86.0

### Minor Changes

- Added the `RESPONSE_HEADER_CHECK` check to Respect to verify that responses include the required headers and that header values match the API description.
  To relax the check, use `--severity RESPONSE_HEADER_CHECK=warn` or `--severity RESPONSE_HEADER_CHECK=off`.

### Patch Changes

- Fixed an issue where `lint` reported false `outputs-defined` errors and `respect` didn't run an Arazzo description when two workflows had steps with the same `stepId`.
  Two workflows can use the same `stepId` without false errors, and the rule reports a reference to a step of another workflow.
- Fixed an issue where the `generate-client` command typed an `enum` of `type: integer` as a floating-point number in the `php`, `java`, `python`, and `go` clients.
  The `php` and `java` clients generate a native enum for a schema in `components` that is an integer `enum`.
- Fixed an issue where the `php` client of the `generate-client` command failed with the `could not be converted to string` error when a path parameter was an enum.
- Updated @redocly/client-generator to v0.10.9.
- Updated @redocly/openapi-core to v2.86.0.
- Updated @redocly/platform-integration to v2.86.0.
- Updated @redocly/respect-core to v2.86.0.

## 2.85.0

### Minor Changes

- Added the `no-step-requestBody-with-workflowId` rule for Arazzo descriptions.
  It reports the `requestBody` of a step that uses `workflowId`, because a request body is only passed to an operation.
- Added the `spec-no-invalid-runtime-expressions` rule for Arazzo descriptions.
  It reports an invalid runtime expression in the `outputs` of a workflow or a step, in the `context` of a criterion or a selector, in the `reference` of a reusable object, and in the `operationPath` or the `channelPath` of a step.
- Added the `spec-step-dependsOn-defined` rule for Arazzo 1.1.0 descriptions.
  The rule reports a step whose `dependsOn` list has a value that does not reference a defined step.
- Added `format` validation to the response schema checks in Respect, using the same formats as the lint rules.
  For example, a response value with `format: date-time` that is not a valid date-time fails the schema check.

### Patch Changes

- Fixed an issue where the `struct` rule did not validate a Selector Object used as the `value` of a parameter in an Arazzo 1.1 description.
- Fixed an issue where the `drift` and `proxy` commands skipped an OpenAPI description with the `Maximum call stack size exceeded` warning when it shared a file with a recursive schema with another description in the same folder.
- Fixed an issue where Respect could take a long time to evaluate a string with many unclosed `$faker` calls.
- Fixed an issue where Respect failed with the `Maximum call stack size exceeded` error when more than one Arazzo file in a run used the same OpenAPI description with a recursive schema.
- Fixed an issue where Respect failed with the `Maximum call stack size exceeded` error when a workflow `inputs` schema was recursive.
- Fixed an issue where Respect did not evaluate a runtime expression with a name that starts with a digit, an underscore, or a hyphen, such as `$inputs._token`, or an `$inputs` expression with a JSON Pointer, such as `$inputs.customer#/name`.
- Fixed an issue where Respect didn't evaluate runtime expressions with characters that the Arazzo specification allows in JSON Pointers or query and path parameter names.
- Updated @redocly/openapi-core to v2.85.0.
- Updated @redocly/platform-integration to v2.85.0.
- Updated @redocly/respect-core to v2.85.0.

## 2.84.0

### Minor Changes

- Added support for the OAuth2 `clientCredentials` and `password` flows to the `x-security` extension in Respect.

### Patch Changes

- Fixed an issue where the `struct` rule didn't report an Arazzo criterion that has a `type` and no `context`.
- Fixed an issue where the `struct` rule reported an Arazzo request body that had no `payload`, even though the field was optional.
- Fixed an issue where the `drift` and `proxy` commands skipped the `schema-consistency` rule with the `Maximum call stack size exceeded` warning when a schema had a discriminator with many values.
- Fixed an issue where the `drift` and `proxy` commands checked a value against a recursive schema only down to the first level of recursion, so a mismatch below it was not reported.
- Fixed an issue where the `generate-client` command typed a schema as `unknown` when its `$ref` pointed at a schema that was itself only a `$ref`.
- Fixed an issue where the `generate-client` command dropped the keywords next to a schema `$ref` in OpenAPI 3.1 and later descriptions.
  The generated types and schemas combine the `properties`, `required`, `allOf`, `oneOf`, and `anyOf` next to a `$ref` with the referenced schema.
  A schema in `components` that is only a `$ref` takes the `description` and `deprecated` written next to it.
- Updated the `project clone` command to address the project by its organization and project IDs in the Git remote URL, also when the project is given by slugs.

  Updated the `project pr create` and `project pr status` commands to call the Redocly platform API by IDs, and to show the Git command that switches a clone made with slugs to IDs.

- Fixed an issue where Respect failed steps that called a workflow from a previously run Arazzo description with `Property time is not expected here` and `Property checks is not expected here` errors.
- Fixed an issue where the Respect schema check failed with the `Ajv error: Maximum call stack size exceeded` message when a response schema had a discriminator with many values.
- Fixed an issue where the Respect schema check failed with the `Ajv error: discriminator: requires oneOf or anyOf composite keyword` message when a response schema had a `discriminator` without `oneOf` or `anyOf`.
  Respect checks such a response against the rest of the schema.
- Fixed an issue where Respect ignored the `rfc9535` version of a `jsonpath` criterion.
  A criterion with `type: { type: jsonpath, version: rfc9535 }` queries its `context` value the same way as a Selector Object, so `$[?(@.category == "dessert")]` filters the items of a list.
- Fixed an issue where Respect failed a step with the `Maximum call stack size exceeded` error when a request or a response was described with a recursive schema.
  Respect checks a response against a recursive schema instead of skipping the schema check with a warning.
- Fixed an issue where the Respect schema check failed with the `must have required property` message when a response did not have a required property that is marked `writeOnly` through `allOf`.
- Updated @redocly/client-generator to v0.10.7.
- Updated @redocly/openapi-core to v2.84.0.
- Updated @redocly/platform-integration to v2.84.0.
- Updated @redocly/respect-core to v2.84.0.

## 2.83.0

### Minor Changes

- Added the `spec-step-parameters-in-required` rule for Arazzo descriptions.
  It reports a step or workflow parameter without the `in` field, unless it only reaches steps that use `workflowId`.
- Fixed an issue where the `fileDependencies` field of the `bundle` command's `--metafile` file was always empty.
  `fileDependencies` lists the bundled files, relative to the current directory.
- Changed the `bundle` command so that the `--output` option takes precedence over the `output` option of an API in `redocly.yaml`.
  The precedence applies when you pass the API to the command, for example `redocly bundle <api> --output <file>`.

  **Note:** To keep writing the bundle to the `output` path from `redocly.yaml`, remove `--output` from the command.

- Deprecated running the `build-docs`, `stats`, `score`, and `scorecard-classic` commands without the `api` argument.
  Without the argument, these commands process the first API in `redocly.yaml` and display a deprecation banner.
  To prepare for a later release that requires the argument, pass an API alias or path, for example `redocly build-docs <api>`.
- Added support for Arazzo 1.1.0 Selector Objects with a `jsonpath` or `jsonpointer` type to the `respect` command.
  A Selector Object in step or workflow `outputs`, a parameter value, a request body payload, or a replacement value gives the data that the selector picks from its `context`.

### Patch Changes

- Fixed an issue where the `bundle` command wrote the metadata file of `--metafile` with the data of the last API when it bundled several APIs.
  The command only writes a metadata file when it bundles a single API.
- Changed the `generate-client` command to ignore the `clientOutput` option of an API when you pass the path to the API's `root` file instead of the API alias.

  **Note:** To keep writing the client to the `clientOutput` path, pass the API alias to the command.

- Fixed an issue where the `generate-client` command wrote the client of the first API and then failed when the clients of two APIs had the same output path.
- Fixed an issue where the `generate-client` command failed when `errorMode: result` was set together with the `tanstack-query` or `swr` generator.
- Fixed an issue where the `criteria` of a success or failure action in `respect` could not read the workflow inputs.
  A condition such as `$inputs.flag == true` was always false, so the action never ran.
- Fixed an issue where a `jsonpath` criterion always failed when its condition started with a member name, as in `$.items[?(@.category == "dessert")]`.
  Respect applies such a condition to the `context` value, the same way as a Selector Object.
- Fixed an issue where a `jsonpath` success criterion did not match when its condition had a runtime expression inside quotes, as in `$[?(@.status == "{$inputs.expectedStatus}")]`.
- Fixed an issue where `respect` sent `[object Object]` instead of a form when a step did not set `contentType: multipart/form-data` in its `requestBody`, and the content type came from the OpenAPI operation or from a `Content-Type` header parameter.
  A `$file(...)` reference in the payload of such a step is loaded as a file when the request body of the operation is `multipart/form-data`.
- Fixed an issue where `respect` sent `[object Object]` in a `multipart/form-data` request body when a runtime expression gave an object.
  The object is sent as `parent[child]` fields and a list as repeated fields, the same way as values written in the description.
  A payload that a runtime expression sets as a whole is sent as a form.
- Fixed an issue where `respect` reported `Invalid JSON Pointer` for a valid replacement `target` when the replacement `value` could not be evaluated.
  The step fails with the error of the value.
- Fixed an issue where Respect failed a step that calls a workflow with `workflowId` when the step's `outputs` used `$inputs`, `$steps`, or `$workflows`.
  The expressions also work in the `selector` of a Selector Object, for example `{$inputs.name}`.
- Improved the error that Respect reports when an output of a step that calls a workflow with `workflowId` fails to resolve: the message now names the output.
- Fixed an issue where Respect reported an extra `unexpected error` for a step that calls a workflow with `workflowId` when the called workflow failed and left a value that the `outputs` of the step read unset.
- Fixed an issue where Respect did not explain why an output of a step that calls a workflow with `workflowId` had no value when it read the request or the response, as in `$response.body` or `$statusCode`.
  The step now fails with a message that says it sends no request, the same as for its success criteria.
- Updated @redocly/client-generator to v0.10.6.
- Updated @redocly/openapi-core to v2.83.0.
- Updated @redocly/platform-integration to v2.83.0.
- Updated @redocly/respect-core to v2.83.0.

## 2.82.0

### Minor Changes

- Added the `spec-action-workflowId-defined` rule for Arazzo descriptions.
  It reports a success or failure action whose `workflowId` does not reference an existing workflow.

### Patch Changes

- Fixed an issue where the `spec-sourceDescriptions-defined` rule reported the `workflowId` of a success or a failure action with the `end` type.
- Fixed an issue where the `preview` command previewed the whole workspace package instead of the requested directory when a user ran it with `npx` in an npm workspace.
  The issue occurred when the command ran from a subdirectory of the package, or when the `--project-dir` option pointed to a subdirectory.
- Fixed an issue where Respect failed a step when its `end` action had a `workflowId` that did not reference an existing workflow.
  The `workflowId` of an `end` action is not relevant, so Respect no longer resolves it.
- Updated @redocly/openapi-core to v2.82.0.
- Updated redoc to v3.2.0.
- Updated @redocly/respect-core to v2.82.0.

## 2.81.0

### Minor Changes

- Added the `spec-action-stepId-defined` rule for Arazzo descriptions.
  It reports a success or failure action whose `stepId` does not reference a step of the current workflow.
- Added the `spec-sourceDescriptions-defined` rule for Arazzo descriptions.
  The rule reports a `$sourceDescriptions.<name>` reference in the `operationPath`, `channelPath`, `workflowId`, or `dependsOn` of a step, or in the `workflowId` of a success or failure action, when no source description with that name is defined.
- Added the `spec-step-operationId-resolved` rule for Arazzo descriptions.
  The rule reports a step whose `operationId` does not resolve to an operation in an OpenAPI source description, or names an operation that several source descriptions define.
  To check that, `lint` loads the OpenAPI source descriptions of an Arazzo description.
- Added the `spec-step-workflowId-defined` rule for Arazzo descriptions.
  It reports a step whose `workflowId` does not reference an existing workflow.
- Added standalone binaries for Linux, macOS, and Windows that need no Node.js, with a `SHA256SUMS` checksums file, to each GitHub release.
- Changed the built-in rulesets to enable `spec-example-values` instead of the deprecated `no-example-value-and-externalValue` rule.
  The configuration linter warns about the deprecated rule.

### Patch Changes

- Fixed commands that reported you as logged out when another Redocly CLI or editor process refreshed the same login session at the same time.
  A refreshed session is now also used when the credentials file can't be updated.
- Fixed an issue where an example with `externalValue` and a `value` of `0`, `false`, `null`, or an empty string was not reported.
- Updated @redocly/openapi-core to v2.81.0.
- Updated @redocly/platform-integration to v2.81.0.
- Updated @redocly/respect-core to v2.81.0.

## 2.80.0

### Minor Changes

- Added the `spec-action-mutually-exclusive-fields` rule for Arazzo descriptions.
  The rule reports a success or failure action that uses both `stepId` and `workflowId`.
- Added the `spec-outputs-invalid-map-name` rule for Arazzo descriptions.
  The rule reports a workflow or step output name that does not match the regular expression `^[a-zA-Z0-9\.\-_]+$`, as the Arazzo specification requires.

### Patch Changes

- Fixed an issue where `lint` stopped with an error instead of reporting the problems when the `sourceDescriptions`, `workflows`, `steps`, or `dependsOn` of an Arazzo description was not a list or had an empty item.
- Fixed an issue where the `struct` rule didn't report an empty `successCriteria` list of an Arazzo step or an empty `criteria` list of a success action.
- Fixed an issue where the `struct` rule didn't report an Arazzo workflow with an empty `steps` list.
- Fixed an issue where the `struct` rule didn't report an Arazzo description with an empty `workflows` list.
- Improved the error messages for misconfigured configurable rules.
  The error names the rule and is reported even if the API description has no node of the rule's subject type.
- Fixed an issue where `drift` reported a valid decimal value, such as `98.8` for `multipleOf: 0.1`, as a schema mismatch.
- Fixed an issue where the `no-invalid-schema-examples`, `no-invalid-media-type-examples`, and `no-invalid-parameter-examples` rules reported a valid decimal example.

  The rules accept a value that differs from a multiple by less than one millionth of `multipleOf`, such as `1.0000001` for `multipleOf: 1`.

- Fixed type errors in the generated TypeScript client when a project's `tsconfig.json` didn't include the `DOM` lib.
- Fixed an issue where `join` and `split` folded long YAML strings into several lines and changed multi-line strings from literal style (`|`) to folded style (`>`).
- Fixed an issue where Respect left the runs of the workflows from a `dependsOn` list out of the results.
- Fixed an issue where `respect` reported `unexpected error` instead of `global timeout error` for a workflow when the execution timeout stopped a workflow from its `dependsOn` list.
- Fixed an issue where `respect` reported a valid decimal value, such as `98.8` for `multipleOf: 0.1`, in a response or in workflow inputs.
- Fixed an issue where `respect` counted steps that sent no request, such as the steps skipped after the execution timeout, in `totalRequests` of the JSON output.
- Updated @redocly/client-generator to v0.10.3.
- Updated @redocly/openapi-core to v2.80.0.
- Updated @redocly/platform-integration to v2.80.0.
- Updated @redocly/respect-core to v2.80.0.

## 2.79.0

### Minor Changes

- Added the `--extends` option to the experimental `diff` command.
  The option replaces the `extends` list of the configuration file for one run, so `--extends=diff-recommended` turns on the diff rules without a change to the file.
- Added support for MCP servers of protocol version `2026-07-28` to the experimental `introspect-mcp` command.

  **Note:** A server that supports both `2026-07-28` and an earlier protocol version is now recorded with `protocolVersion: 2026-07-28`.
  If `--check` reports the description as out of date, run the command without `--check` and commit the file.

- Added recommendations to the experimental `score` command.
  It ranks the edits that raise the Agent Readiness score by their simulated impact and displays the score that all safe edits reach together.
  The JSON output also lists the design findings that no documentation edit fixes.
- Added support for Git revisions to the experimental `diff` command.
  An argument in the `<revision>:<path>` form, such as `origin/main:openapi.yaml`, reads the API description and the files it references from that revision.

### Patch Changes

- Fixed an issue where `respect` counted and listed a request twice in the JSON output when the execution timeout ended the retries of a step.
- Fixed an issue where `respect` waited for a retry or ran a sub-workflow step after the execution timeout, and reported `globalTimeoutError: false` in the JSON output when the timeout ended a retry.
- Fixed an issue where Respect counted a step that calls a workflow as a request in `totalRequests` of the JSON output when the step reported a failed check of its own.
- Fixed an issue where Respect skipped the `successCriteria` of a step that calls a workflow with `workflowId`.
  Respect checks them against the outputs of the called workflow, read as `$outputs`.
  A failed criterion fails the step and runs its `onFailure` actions.
  The criteria and the parameters of the step's `onSuccess` and `onFailure` actions read `$outputs` the same way.
- Fixed an issue where Respect ran the `onSuccess` actions and the next steps after a step that calls a workflow failed to resolve one of its `outputs`.
  The step runs its `onFailure` actions, and the workflow ends when it has none.
- Added a link to the `score` command documentation at the end of its output.
- Changed the `score` command to count error responses only toward error clarity, so the schemas and examples of error responses no longer change the example, documentation, constraint, schema, and dependency metrics of an operation.
- Fixed an issue where the `score` command lowered the example coverage of operations without a response body and reported missing response examples for them.
- Fixed an issue where the `score` command counted a shared response or request body only for the first operation that referenced it.
- Fixed an issue where the `skills` command failed when the `skills` path of an agent, such as `.claude/skills`, was a file or a broken symbolic link.
  The command skips that path with a warning and installs the skills into the other folders.
- Updated @redocly/respect-core to v2.79.0.

## 2.78.0

### Minor Changes

- Added the `spec-querystring-parameters` rule for Arazzo 1.1.0 descriptions.
  The rule reports a step that has more than one `querystring` parameter or mixes `querystring` with `query` parameters, counting the parameters of its workflow.
- Added a warning to the `respect` command for workflow inputs that don't match the workflow's `inputs` schema.
  The workflow still runs with the inputs as given.
- Added support for the `querystring` parameter location of Arazzo 1.1.0 and OpenAPI 3.2 to the `respect` command.
  A step or workflow parameter with `in: querystring` sets the whole query string of the request.
  A step without `parameters` takes a required `querystring` parameter from the OpenAPI description, the same way as the other parameters.
- Updated redoc to v3.1.0.

### Patch Changes

- Fixed an issue where a Respect step that uses an AsyncAPI source description failed with `Unknown description name`.
  The step now reports that Respect does not support AsyncAPI yet and links the Redocly CLI repository to upvote or open an issue.
- Fixed an issue where `respect` skipped the content type check for a response described only by the `default` response.
- Fixed an issue where `respect` failed to find an operation by `operationId` when an empty path item or an empty operation came before it in the OpenAPI description.
- Fixed an issue where `respect` failed when a workflow `inputs` schema had a `default` at its top level or at the top of `env`, or used a keyword that JSON Schema does not define, such as `example` or an `x-` extension.
- Fixed an issue where `respect` did not mask `format: password` fields of a request body or a response described under a wildcard media type, such as `*/*` or `application/*`.
- Fixed an issue where `respect` checked a response against the first matching wildcard media type instead of the most specific one.
  `application/*` wins over `*/*` regardless of their order.
- Fixed an issue where `respect` did not evaluate a runtime expression embedded in a string value inside other braces, such as `'{"search":"{$inputs.search}"}'`.
  A `$faker` call in such a value no longer removes the surrounding braces.
- Fixed an issue where `respect` did not apply its own lint rules, such as `no-criteria-xpath` and the `x-security` rules, to Arazzo 1.1.0 descriptions.
- Fixed an issue where `respect` failed the status code check and skipped the content type and schema checks for a response described with a status code range, such as `2XX`.
- Fixed an issue where Respect printed a secret path parameter of an `x-operation` URL unmasked in the request URL of the `--verbose` output.
- Updated @redocly/openapi-core to v2.78.0.
- Updated @redocly/platform-integration to v2.78.0.
- Updated @redocly/respect-core to v2.78.0.

## 2.77.0

### Minor Changes

- Changed the usage telemetry event of the generated clients to the CloudEvent schema of the other Redocly CLI events.

### Patch Changes

- Fixed an issue where the `push-status` and `push --wait-for-deployment` commands did not show why a deployment to Redocly platform failed.
  The error message lists the failed checks, and the command output includes the link checker result.
- Changed JSON Pointers in `respect` runtime expressions to accept every character that the Arazzo grammar allows, so put a space before `&&` that follows a pointer, as in `$response.body#/flag && $statusCode == 200`.
- Added support for the `~0` and `~1` escapes in JSON Pointers of `respect` runtime expressions, so a pointer can reach a key that contains `~` or `/`.
- Fixed an issue where `respect` reported an unresolved workflow output instead of the failed step that caused it, and stopped the other workflows of the file.
- Fixed an issue where `respect` could run values from API responses and step outputs as code when it evaluated runtime expressions.
- Changed `respect` runtime expressions to read a backslash in a string literal as written, so `"a\nb"` no longer contains a newline.
- Updated @redocly/client-generator to v0.10.0.
- Updated @redocly/openapi-core to v2.77.0.
- Updated @redocly/platform-integration to v2.77.0.
- Updated @redocly/respect-core to v2.77.0.

## 2.76.0

### Patch Changes

- Fixed an issue where `respect` sent `cnonce="undefined"` in every HTTP Digest `Authorization` header instead of a random client nonce.
- Fixed an issue where `respect` failed HTTP Digest authentication when the server's `WWW-Authenticate` header had no `opaque` parameter.
- Fixed an issue where `respect` failed HTTP Digest authentication when a value in the server's `WWW-Authenticate` header contained `=` or `,`, such as a base64 nonce with padding.
- Updated @redocly/platform-integration to v2.76.0.
- Updated @redocly/respect-core to v2.76.0.

## 2.75.0

### Minor Changes

- Added support for the `platform` option and the `access.rbac.platform` scope in `redocly.yaml`.
- Added a warning for deprecated options in `redocly.yaml`, for example `reunite`, which `platform` replaces.

### Patch Changes

- Fixed an issue where the generated PHP client threw a `TypeError` on a response with a `oneOf` or `anyOf` value without a discriminator.
- Fixed an issue where the generated PHP client named a type twice in a discriminated union whose member is itself a union, which PHP rejects.
- Updated @redocly/client-generator to v0.9.2.
- Updated @redocly/openapi-core to v2.75.0.

## 2.74.0

### Patch Changes

- Fixed an issue where `lint` reported Media Type Objects under `components.mediaTypes` in OpenAPI 3.2 descriptions as invalid.
  A `$ref` to such an object goes in a `content` entry, as the specification defines.
- Fixed an issue where `lint` reported the `encoding`, `prefixEncoding`, and `itemEncoding` fields of a nested Encoding Object in OpenAPI 3.2 descriptions as invalid.
  The `spec-no-invalid-encoding-combinations` rule also checks nested Encoding Objects.
- Fixed the messages of configurable rules and the codeframes in the `json` output so that they no longer carry terminal color codes.
- Fixed the `spec-strict-refs` rule so that it no longer reports a `$ref` to a Media Type Object in a `content` entry of OpenAPI 3.2 descriptions.
- Updated @redocly/openapi-core to v2.74.0.

## 2.73.0

### Minor Changes

- Added usage telemetry and the `onSettled` hook to the generated Go, Python, and PHP clients.
  Renamed a schema named `UsageTelemetry`, `UsageTelemetryOptions`, `UsageTelemetryEvent`, `NewUsageTelemetry`, or `FlushUsageTelemetry` in every generated client, for example to `UsageTelemetry_2`, so that it does not clash with the usage telemetry code.
  If your code uses one of these generated types, update its name.
- Added the `--report` option to the `generate-client` command.
  It writes a JSON file with the operations of each API and the warnings of the run, each with a stable kind.
  A custom or ejected generator gets `reportFinding` in its `run` input, to add its own warnings to the report.

  **Note:** `wrappableOperations` from `@redocly/client-generator/contracts/typescript` takes `reportFinding` as its third argument.
  A custom or ejected `swr` or `tanstack-query` generator must pass the `reportFinding` that its `run` receives.

- Added the `no-server-variables-empty-enum` rule to the `spec` ruleset for OpenAPI 3.1 and 3.2 descriptions, where the specification requires a non-empty `enum` that holds the `default` value.

### Patch Changes

- Fixed an issue where the generated PHP client threw `TimeoutError` for a refused connection instead of a transport error.
- Fixed an issue where the TypeScript usage telemetry counted 0 attempts for a call aborted before its first attempt, so an event had fewer attempts than calls.
- Fixed an issue where the generated PHP client retried a `POST` or `PATCH` without an `Idempotency-Key`, and retried a `501` or a `505` to `599`.
  The default retry follows the same rule as the other generated clients.

  **Note:** To retry a `POST` or `PATCH`, pass an `idempotencyKey` to the call, or pass a `retryOn` callable in `Config->retry`.

- Updated @redocly/client-generator to v0.9.0.
- Updated @redocly/openapi-core to v2.73.0.

## 2.72.1

### Patch Changes

- Updated @redocly/openapi-core to v2.72.1.

## 2.72.0

### Minor Changes

- Added a one-time announcement about the agent skills and the `skills` command, shown the first time you run Redocly CLI.
  To turn off announcements, set the `REDOCLY_SUPPRESS_NOTIFICATIONS` environment variable to `true`.
- Added the `java` generator to the `generate-client` command.
- Added an experimental `diff` command that compares two API descriptions, reports changes, and rates every change by the semver bump it requires (`patch`, `minor`, or `major`).
  `--fail-on` sets the impact that fails the run and `--check-version` verifies that `info.version` was bumped accordingly.

### Patch Changes

- Fixed an issue where `respect` ignored the `dataValue` field of OpenAPI 3.2 examples when a step took its parameters or request body from the API description.
- Fixed an issue where `respect` ignored parameters defined on a path item when a step used `operationId` and took its request data from the API description.
- Updated the `generate-spec`, `generate-arazzo`, and `recheck` commands to print their execution time in milliseconds, the same as the `lint` and `bundle` commands.
- Updated @redocly/client-generator to v0.8.0.
- Updated @redocly/openapi-core to v2.72.0.
- Updated @redocly/respect-core to v2.72.0.
- Updated @redocly/reunite-integration to v2.72.0.

## 2.71.2

### Patch Changes

- Fixed an issue where the `no-unresolved-refs` rule reported discriminator mapping values that are schema names (for example, `dog: Dog`) as unresolved references.
  The rule still reports schema names that do not match a schema in `components.schemas`.
- Fixed an issue where the `drift` and `generate-spec` commands crashed with a stack trace when the traffic file or folder didn't exist, and the `generate-spec` command when the traffic had no matching HTTP exchanges.
- Fixed an issue where the `bundle` command didn't resolve a `$ref` in an overlay that pointed to a local file when the API description was a URL.
  The command tried to download the file from the server that hosts the API description instead of reading it from disk.
- Fixed an issue where the generated TypeScript client lost usage telemetry counts when the telemetry endpoint was unreachable or returned a `408`, `429`, or `5xx` status.
  The client adds these counts to the next send.
- Updated @redocly/client-generator to v0.7.13.
- Updated @redocly/openapi-core to v2.71.2.

## 2.71.1

### Patch Changes

- Fixed `writeOnly` properties in response types, mock data that broke the API description, and generated code that failed strict type checks.
- Updated @redocly/client-generator to v0.7.12.

## 2.71.0

### Minor Changes

- Added the early access `project pr create` and `project pr status` commands to open a pull request in Redocly platform for the current branch of a cloned project and to show its status.

### Patch Changes

- Updated @redocly/reunite-integration to v2.71.0.

## 2.70.0

### Minor Changes

- **Breaking**: Updated the `build-docs` command to Redoc 3 and added support for AsyncAPI descriptions and GraphQL schemas.
  Added the `--openapi`, `--asyncapi`, `--graphql`, and `--inlineBundle` options.
  Removed `--theme.openapi` and `--disableGoogleFont`, pass Redoc options with `--openapi` instead.
  Some Redoc 2 options were renamed or removed, see the [`build-docs` documentation](https://redocly.com/docs/cli/commands/build-docs).
  The command now applies the [decorators](https://redocly.com/docs/cli/decorators) and [preprocessors](https://redocly.com/docs/cli/configuration/reference/preprocessors) from the configuration file.
  Pages built with the `build-docs` command now send [Redoc telemetry](https://redocly.com/docs/redoc/telemetry) from readers' browsers by default.

## 2.69.0

### Minor Changes

- The `preview` command now runs `@redocly/framework` and accepts the `pro`, `scale` and `enterprise` plans with the `--plan` option.
  A project whose `package.json` lists `@redocly/realm`, `@redocly/redoc`, `@redocly/revel`, `@redocly/reef` or one of their blends still previews with that package.
  The `--product` option is deprecated.

## 2.68.0

### Minor Changes

- Added support for the `parameters` field of Arazzo 1.1.0 success and failure actions to the `respect` command.
  When an action references a workflow with `workflowId`, `respect` passes the action's parameters to that workflow as inputs.

### Patch Changes

- Fixed an issue where the `struct` rule didn't report Arazzo 1.1.0 success and failure actions that had `parameters` without a `workflowId`, or action parameters with an `in` field.
  Action parameters are passed as inputs to the target workflow, so they require a `workflowId` and can't have an `in` field.
  Existing Arazzo descriptions with these actions fail `lint`, and `respect` doesn't run them.
- Fixed an issue where `respect` didn't retry a step when its `retry` failure action had no `retryLimit`.

  **Note:** Previously, a workflow continued with the next step after a step had failed and used up its retries.

- Fixed an issue where `respect` skipped a `retry` failure action after an earlier `retry` action of the same step had used up its retries.
- Updated @redocly/openapi-core to v2.68.0.
- Updated @redocly/respect-core to v2.68.0.

## 2.67.1

### Patch Changes

- Fixed an issue where the `respect` command kept the inputs that a step passed to a workflow in the same file.
  Later runs of that workflow used them instead of their `--input` values or schema defaults.
- Updated @redocly/respect-core to v2.67.1.

## 2.67.0

### Minor Changes

- Added an `excludedMethods` option to the `operation-4xx-response` rule, which skips operations that use the listed HTTP methods.

### Patch Changes

- Updated @redocly/openapi-core to v2.67.0.

## 2.66.1

### Patch Changes

- Fixed an issue where the generated PHP and Python clients failed when a discriminator mapping pointed to a schema that is itself a `oneOf`.
- Updated @redocly/client-generator to v0.7.5.

## 2.66.0

### Minor Changes

- Added the `skills` command that installs the Redocly CLI agent skills for AI coding agents.

### Patch Changes

- Updated @redocly/openapi-core to v2.66.0.
- Updated @redocly/reunite-integration to v2.66.0.

## 2.65.1

### Patch Changes

- Fixed the `no-schema-type-mismatch` rule to report `properties` on any non-`object` type and `items` on any non-`array` type, such as `type: string` with `properties`.
  Previously, the rule only reported `properties` on `array` and `items` on `object`.

  **Note:** Because the rule is an error in the `recommended` ruleset, descriptions that passed before may now fail.

- Fixed an issue where the `struct` rule incorrectly reported an error for `type: file` in response schemas of OpenAPI 2.0 API descriptions.
- Updated @redocly/openapi-core to v2.65.1.

## 2.65.0

### Minor Changes

- Added the `--openapi-version` option to the `generate-spec` command to choose between OpenAPI `3.1` and `3.2` (the default) for the generated description.

### Patch Changes

- Fixed the message of the `capitalization` assertion in `recheck` rules so that it names the style, such as "sentence case", instead of printing `$sentence`.
- Fixed `redocly recheck --fix` so that the report lists only the findings that remain after the fixes, not the findings it just fixed.
- Fixed the `redocly recheck --fix` summary so that inserted text with a line break prints as `\n` instead of breaking the output line.
- Updated @redocly/recheck to v2.65.0.

## 2.64.1

### Patch Changes

- Fixed an issue where the `respect` command altered string values in runtime expressions that contained a dot followed by a digit.
  For example, a token read through `$response.body#/token` or a quoted value in success criteria.
- Fixed an issue where `lint` and `bundle` crashed with `Unknown type name found: string` on OpenAPI 3.2 descriptions that had a `deviceAuthorization` OAuth flow with non-empty `scopes`.
- Updated @redocly/openapi-core to v2.64.1.
- Updated @redocly/respect-core to v2.64.1.

## 2.64.0

### Minor Changes

- Added the `onSettled` middleware hook to the generated TypeScript client.
  Added the `client.telemetry` option to the `generate-client` command.

### Patch Changes

- Updated @redocly/client-generator to v0.7.0.
- Updated @redocly/openapi-core to v2.64.0.
- Updated @redocly/reunite-integration to v2.64.0.

## 2.63.0

### Minor Changes

- Added the `body-link` pagination style to the `generate-client` command.
  Generated clients use it to follow the next page URL from a field in the response, set with the `nextLink` option.

  The `tanstack-query` generator also creates infinite query options for these operations.

### Patch Changes

- Fixed request timeouts in the generated TypeScript client for older browsers that don't support `AbortSignal.timeout()` or `AbortSignal.any()`. Timed-out requests correctly throw `TimeoutError` instead of `AbortError` in Chrome 103–123.
- Fixed an issue where the generated Go client sent duplicate query parameters when it followed a next page link.
- Updated @redocly/client-generator to v0.6.0.

## 2.62.2

### Patch Changes

- Fixed an issue where the `login` and `push` did not exit after a request through a proxy timed out.
- Fixed an issue where the `login`, `push`, and other Reunite commands failed on Node.js 26.
  Updated `undici` to the `7.30.0` version.
- Updated `handlebars` to `4.7.10` to resolve `CVE-2026-106444`, `CVE-2026-106445`, and `CVE-2026-106446`.
- Fixed an issue where the `respect` command ignored the `--mtls` certificates when a request went through a proxy.
- Updated @redocly/reunite-integration to v2.62.2.

## 2.62.1

### Patch Changes

- Fixed the `project clone` command so that Git keeps finding its credential helper after a clone run with `npx` or `pnpm dlx`.

## 2.62.0

### Minor Changes

- Added support for `in: querystring` parameters to the experimental `drift` command.
  The command validates the whole query string against the parameter's schema, instead of reporting every query key as undocumented.
  In `--coverage`, each key of a form-urlencoded querystring schema counts as a separate parameter.
- Added the early access `project clone` command to work with a Redocly-hosted Reunite project as a Git repository.

### Patch Changes

- Fixed the `schema-consistency` rule of the `drift` command so that a required `readOnly` property in a parameter schema is no longer reported as missing from the request.
- Updated @redocly/reunite-integration to v2.62.0.

## 2.61.0

### Minor Changes

- Added pass-through stream request bodies to the generated TypeScript, Python, Go, and PHP clients.
  A stream body is sent as is in one attempt, and the caller's `Content-Type` wins over the one in the API description.

### Patch Changes

- Added a deprecation warning for Node.js 20.x.
  Update to Node.js 22.12.0 or higher.
- Updated `@modelcontextprotocol/sdk` to `1.32.1` to resolve `GHSA-6qxp-vccf-f47h`.
- Updated @redocly/client-generator to v0.5.0.
- Updated @redocly/openapi-core to v2.61.0.
- Updated @redocly/reunite-integration to v2.61.0.

## 2.60.0

### Minor Changes

- Added the `--file-name-conflicts-severity` option for the `split` command to control how file name conflicts are reported.

### Patch Changes

- Fixed an issue where `split` lost content when two components, paths, webhooks, channels, operations, or code samples got the same file name.

  **Warning:** `split` output may differ from older releases: when several names would share one file, each later file now gets a `-n` suffix, where `n` is its order, for example `user-2.yaml` next to `User.yaml`.

## 2.59.0

### Minor Changes

- Improved `redocly recheck` to lint the `description` fields of API descriptions.
  Findings report the source line and column.
  You can suppress the findings by file, rule, and pointer, or adjust rules for descriptions only.

  **Note:** `ResolvedRecheckConfig` gains a required `descriptionRules` field.
  Library code that builds that object by hand must set it.

### Patch Changes

- Updated `brace-expansion` to `2.1.7` and `5.0.12`, `dompurify` to `3.4.16`, `fast-uri` to `3.1.8`, and `js-yaml` to `5.4.3` to resolve `CVE-2026-102276`, `CVE-2026-102277`, `CVE-2026-102278`, `CVE-2026-86472`, `GHSA-p98j-92pf-mc4p`, and `GHSA-r3ph-w7gj-g6xm`.
- Updated `oxfmt` to `0.72.0` and `tinypool` to `2.2.0` to resolve `CVE-2026-104848` and `CVE-2026-104849`.
- Updated `proxy-addr` to `2.0.8` and `source-map-js` to `1.2.2` to resolve `CVE-2026-90711` and `CVE-2026-93749`.
- Updated @redocly/openapi-core to v2.59.0.
- Updated @redocly/recheck to v2.59.0.
- Updated @redocly/reunite-integration to v2.59.0.

## 2.58.2

### Patch Changes

- Fixed an issue where the generated PHP client failed with `Undefined constant "OPERATIONS"` when OPcache preload was enabled.
- Updated @redocly/client-generator to v0.4.23.

## 2.58.1

### Patch Changes

- Improved performance of the `no-invalid-media-type-examples`, `no-invalid-schema-examples`, and `no-invalid-parameter-examples` rules by reusing validators for schemas that are referenced or repeated.
- Updated @redocly/openapi-core to v2.58.1.
- Updated @redocly/reunite-integration to v2.58.1.

## 2.58.0

### Minor Changes

- Added the `--coverage` and `--coverage-output` options to the experimental `drift` command.
  `--coverage` prints how much of the OpenAPI description the recorded traffic exercised.
  `--coverage-output` lists the covered and missing items of every operation in a JSON file.

  Fixed the `schema-consistency` rule of the `drift` command so that a required property marked `readOnly` or `writeOnly` through `allOf` is no longer reported as missing.

  Fixed the `schema-consistency` rule of the `drift` command so that a response body is validated against the response documented for its status code: an exact status match without `content` is no longer validated against the `default` (or `2XX`-style) response schema.

- Added the `redocly recheck` command.
  It lints Markdown prose and structure from the `recheck` block in `redocly.yaml`, with presets named in the root `extends` (for example `recheck/markdown`).
  Presets merge with the `recheck` blocks in `extends` order, like other presets.
  The engine's actions return data.
  The CLI prints it.
  Two agent skills ship in the package under `skills/` and with the repository's other skills: `recheck-lint` runs the command on touched Markdown, and `recheck-config` tunes the `recheck` block.
- Resolved organization and project slugs to IDs in the `push` and `push-status` commands before calling the Reunite API, with a deprecation notice that shows the IDs to use.
  The `--organization` and `--project` options now expect the IDs from the organization and project settings pages in Reunite; slugs are still accepted but deprecated.

### Patch Changes

- Improved the consistency of how configuration file problems are reported.
  Commands with machine-readable output formats, such as `json`, `junit`, `checkstyle`, and `sarif` also report configuration file problems instead of hiding them.
  A configuration file that fails to load displays a specific error message instead of a generic one.

  **Note**: Configuration file problems are printed to `stderr` in the `codeframe` format for every command, regardless of the `--format` option.

- Updated @redocly/openapi-core to v2.58.0.
- Updated @redocly/recheck to v2.58.0.
- Updated @redocly/reunite-integration to v2.58.0.

## 2.57.0

### Minor Changes

- Added `const` checking to the `no-enum-type-mismatch` rule: a `const` value must conform to the schema's `type`, the same way every `enum` value does.

  **Note**: linting output may include new errors for schemas whose `const` value doesn't match their `type`.

### Patch Changes

- Fixed an issue where `no-enum-type-mismatch` dropped violations and reported a wrong location when `type` was written as an array.
- Updated @redocly/openapi-core to v2.57.0.

## 2.56.1

### Patch Changes

- Improved overall startup performance.
- Updated @redocly/openapi-core to v2.56.1.

## 2.56.0

### Minor Changes

- Added support for applying Overlay documents to the `bundle` command output.
  Pass overlays with the new `--overlay` option or list them under `overlays` for an API in `redocly.yaml`.
- Added support for linting Overlay 1.1 and 1.2 documents, including the `copy` action field, the `$self` field, and reusable actions in `components.actions`.
  The `spec-ref-siblings` rule now checks the fields next to a reusable action `$ref` in Overlay documents.

### Patch Changes

- Fixed an issue where `respect` failed with an unexpected error when a step used an `operationId` without the `$sourceDescriptions.<name>.` prefix and the Arazzo file also listed an `arazzo` source description.
  Such `operationId`s are looked up in the `openapi` source descriptions only.
- Updated `undici` to the `6.29.0` version.
- Updated @redocly/client-generator to v0.4.18.
- Updated @redocly/openapi-core to v2.56.0.
- Updated @redocly/respect-core to v2.56.0.
- Updated @redocly/reunite-integration to v2.56.0.

## 2.55.0

### Minor Changes

- Added the `--replace` option to the `push` command.
  `--replace` removes the files under the mount path that are not part of the push.

### Patch Changes

- Fixed `respect` so known secrets are masked in non-JSON request bodies, such as `application/x-www-form-urlencoded` token requests.
- Fixed `respect` so a step fails with a clear error when a runtime expression embedded in a string has no value, such as `Bearer {$outputs.accessToken}`.
- Updated @redocly/openapi-core to v2.55.0.
- Updated @redocly/respect-core to v2.55.0.
- Updated @redocly/reunite-integration to v2.55.0.
- Fixed an issue where the `workflow-dependsOn` rule reported a duplicate when different workflows listed the same workflow in `dependsOn`.

## 2.54.3

### Patch Changes

- Fixed an issue where generated clients attempted to parse compressed archives (`application/gzip`, `application/x-tar`), PDF files, Office documents, audio, video and font responses as JSON instead of decoding them as binary.
- Added the value of the `REDOCLY_ENVIRONMENT` environment variable to the `user-agent` header of the `login`, `push`, and `push-status` requests.
- Updated @redocly/client-generator to v0.4.16.
- Updated @redocly/reunite-integration to v2.54.3.

## 2.54.2

### Patch Changes

- Updated @redocly/openapi-core to v2.54.2.
- Updated @redocly/reunite-integration to v2.54.2.

## 2.54.1

### Patch Changes

- Updated @redocly/reunite-integration to v2.54.1.

## 2.54.0

### Patch Changes

- Updated the `login` command to prevent it from passing the authorization URL through a shell.

  The `login` command no longer waits for the browser launcher to exit.

- Fixed the `push --wait-for-deployment` error message, which reported a failed or timed-out deployment as a file upload failure.
- Fixed the `push-status --wait` command printing the Reunite API sunset warning twice for pushes to the main branch, and the `push` and `push-status` commands dropping the warning when the deployment or the request failed.
- Updated @redocly/reunite-integration to v2.54.0.

## 2.53.3

### Patch Changes

- Fixed `respect` so a same-workflow `goto` no longer cleared `$steps` outputs from steps that already ran.
  Previously, this broke $steps expressions in the target step.
- Updated @redocly/respect-core to v2.53.3.

## 2.53.2

### Patch Changes

- Added `start` and `end` line and column positions to each problem location in the `--format=json` lint output.
- Updated @redocly/openapi-core to v2.53.2.

## 2.53.1

### Patch Changes

- Added a deprecation warning to the `build-docs` command about the upcoming switch to Redoc 3.

## 2.53.0

### Minor Changes

- Added a `disallowDefault` option to the `operation-2xx-response` rule, which requires an explicit 2xx response when enabled.
  There is no change in current behavior.

### Patch Changes

- Updated @redocly/openapi-core to v2.53.0.

## 2.52.1

### Patch Changes

- Updated `redoc` to the `2.5.4` version to fix accessibility problems in the HTML produced by `build-docs`.
  Added the `lang` attribute to the default `build-docs` template.

## 2.52.0

### Minor Changes

- Added agent skills for AI coding assistants: `redocly-cli` for everyday CLI usage, `redocly-lint-rules` for writing configurable rules and custom plugins.
  Install them with `npx skills add https://redocly.com`.
- Added an experimental `inspect-node-types` command to navigate the Redocly's node type tree of an API description.
  `inspect-node-types` helps pick the correct `subject` types for a configurable rule or the correct visitor for a custom plugin.
- Added a `strategy` option to the `component-name-unique` rule, matching the `--component-names-strategy` option of the `bundle` command.
- Added an experimental `introspect-mcp` command that analyzes a running MCP server and records its tools, prompts, resources, and capabilities.
  `introspect-mcp` records its findings in the `x-mcp` extension of an OpenAPI description.

### Patch Changes

- Updated @redocly/openapi-core to v2.52.0.

## 2.51.2

### Patch Changes

- Updated `fast-uri` to the `3.1.7` version to resolve `CVE-2026-75931`, `CVE-2026-75975`, `CVE-2026-75899`, and `CVE-2026-76172`.
- Fixed `drift` and `coverage` failing to match a path template whose segment mixes literal text with parameters, such as `/instances/{worldId}:{instanceId}`.
- Fixed an issue where Redocly config resolution failed when plugins used ESM syntax.
- Updated @redocly/openapi-core to v2.51.2.

## 2.51.1

### Patch Changes

- Fixed an issue where `generate-arazzo` produced a malformed remote description URL in `sourceDescriptions` (`https://` collapsed to `https:/`) when `--output-file` was provided.
- Fixed an issue where `$faker.string.email()` used without options generated addresses at the `undefined.com` domain.
- Updated @redocly/respect-core to v2.51.1.
- Updated `@faker-js/faker` to the `10.6.0` version to resolve the high severity advisory `GHSA-qxc2-j82w-r537`.

## 2.51.0

### Minor Changes

- Enhanced the `generate-arazzo` command to print a ready-to-run `respect` command after generation, including an `--input` placeholder for every workflow input.
- Added `--with-ai`, `--ai-provider`, `--ai-model`, `--ai-concurrency`, and `--max-workflows` options to the `generate-arazzo` command.
  `--with-ai` uses a local AI CLI (`claude`, `codex`, or `cursor`) and OpenAPI descriptions to redesign the generated one-workflow-per-operation skeleton into multi-step workflows.
  The AI designs at most `--max-workflows` workflows (default 10), and the generated file is marked as AI-inferred.
  For descriptions that don't fit a single prompt, the AI first selects scenarios from a compact operation index, then it designs each workflow separately.

### Patch Changes

- Fixed an issue where `respect` and the `x-security-scheme-required-values` rule incorrectly rejected `x-security` HTTP schemes written with non-lowercase casing (such as `Basic`, `Bearer`, or `Digest`).
  RFC 7235 scheme names are case-insensitive.
- Updated @redocly/openapi-core to v2.51.0.
- Updated @redocly/respect-core to v2.51.0.

## 2.50.0

### Minor Changes

- Added a new `schema` assertion for configurable rules.
  The assertion validates a property value against a JSON Schema.

### Patch Changes

- Updated @redocly/openapi-core to v2.50.0.

## 2.49.1

### Patch Changes

- Fixed an issue where rule incorrectly reported a duplicate parameter when two or more `$ref`s pointed to the same path item.
- Updated @redocly/openapi-core to v2.49.1.

## 2.49.0

### Minor Changes

- Added the `no-illogical-composition-keywords` rule.

  **Note**: the rule is set to `warn` in the `recommended` ruleset and to `error` in `recommended-strict`. Existing API descriptions may report new problems.

### Patch Changes

- Fixed an issue where telemetry silently failed to send when `npm` was not available.
- Updated @redocly/openapi-core to v2.49.0.

## 2.48.0

### Minor Changes

- Added agent-friendly client generation: `python`, `go`, `php`, and `cli` generators beside the TypeScript client, each self-documenting with `--docs`, configurable per generator, and available as source in your own repository through `eject-generator`.

### Patch Changes

- Fixed an issue where the `bundle` command didn't resolve `$ref`s inside an AsyncAPI 3 Multi Format Schema Object.
- Fixed an issue where `respect --har-output` recorded an empty `postData` for every request.
  Request bodies are written to the HAR.
  Captures replayed through `drift` can have their request bodies validated instead of silently passing.
- Updated @redocly/client-generator to v0.4.0.
- Updated @redocly/openapi-core to v2.48.0.

## 2.47.0

### Minor Changes

- Added a Vendor Extensions metric to the `stats` command that reports how many distinct `x-` extensions a description file uses and how often each one occurs.

### Patch Changes

- Fixed the `stats` command reporting wrong parameter count for AsyncAPI descriptions.
- Updated @redocly/openapi-core to v2.47.0.

## 2.46.2

### Patch Changes

- Updated @redocly/openapi-core to v2.46.2.

## 2.46.1

### Patch Changes

- Updated `@redocly/ajv` to `^8.18.3`.
- Updated @redocly/openapi-core to v2.46.1.
- Updated @redocly/respect-core to v2.46.1.

## 2.46.0

### Minor Changes

- Added the `spec-ref-siblings` rule that reports properties placed next to a `$ref` which the specification does not allow.

### Patch Changes

- Fixed the `struct` rule to report unexpected fields on AsyncAPI 3 messages and message traits.
- Reduced CLI startup time on Node 22.8 and later reusing Node's on-disk compile cache.
  Set `NODE_DISABLE_COMPILE_CACHE=1` to turn it off.
- Fixed an issue where remote `$ref`s with query parameters in the URL were not resolved.
- Updated @redocly/openapi-core to v2.46.0.

## 2.45.0

### Minor Changes

- Fixed the `bundle` command losing schema keywords (such as `title`, `properties`, or `required`) written next to a `$ref` when the referenced schemas started with their own `$ref`.

### Patch Changes

- Updated @redocly/openapi-core to v2.45.0.

## 2.44.2

### Patch Changes

- Changed the severity of the `security-defined` rule for AsyncAPI 2.x and 3.x in the `recommended` ruleset from `error` to `warn`.
  AsyncAPI descriptions with undefined or unresolved security no longer fail linting by default.
- Updated @redocly/openapi-core to v2.44.2.

## 2.44.1

### Patch Changes

- Updated `undici` to the `6.28.0` version.
- Fixed an issue where the `operation-4xx-problem-details-rfc7807` rule incorrectly reported the `type` and `title` properties inherited through `allOf` as missing.
- Updated @redocly/openapi-core to v2.44.1.

## 2.44.0

### Minor Changes

- Added the `no-duplicated-enum-values` rule that requires all values in an `enum` to be unique.
  The rule is enabled at the `warn` level in the `recommended` ruleset.

  **Note**: linting output may include new warnings for API descriptions that contain duplicated enum values.

- Added the `no-unsafe-markdown` rule that disallows potentially executable content in `description` fields.
  The rule is enabled at the `warn` level in the `recommended` ruleset.

  **Note**: linting output may include new warnings for `description` fields that contain potentially executable content.

### Patch Changes

- Updated @redocly/client-generator to v0.3.0.
- Updated @redocly/openapi-core to v2.44.0.

## 2.43.3

### Patch Changes

- Updated @redocly/respect-core to v2.43.3.

## 2.43.2

### Patch Changes

- Updated @redocly/client-generator to v0.2.0.
- Updated @redocly/openapi-core to v2.43.2.

## 2.43.1

### Patch Changes

- Updated @redocly/openapi-core to v2.43.1.

## 2.43.0

### Patch Changes

- Updated @redocly/openapi-core to v2.43.0.

## 2.42.0

### Minor Changes

- Added an experimental `generate-client` command that generates a typed, zero-dependency TypeScript client from an OpenAPI description — auth, retries, middleware, typed SSE streaming, pagination, and multipart included — plus optional companion generators for Zod validation, TanStack Query and SWR hooks, MSW mocks, and date transformers.
  See the [`generate-client` command reference](https://redocly.com/docs/cli/commands/generate-client) and the [Use the generated client](https://redocly.com/docs/cli/guides/use-generated-client) guide.

### Patch Changes

- Updated @redocly/client-generator to v0.1.0.
- Updated @redocly/openapi-core to v2.42.0.

## 2.41.2

### Patch Changes

- Updated js-yaml from `5.2.1` to `5.2.2` to resolve a vulnerability in YAML parsing.
- Added support for the Arazzo spec-compliant workflow reference form `$sourceDescriptions.<name>.<workflowId>` in `dependsOn`, step `workflowId`, and success/failure action `workflowId`.

  Unresolvable workflow references fail only the affected workflow with a clear error message, and no longer abort the whole run or pass unnoticed.

- Updated @redocly/openapi-core to v2.41.2.
- Updated @redocly/respect-core to v2.41.2.

## 2.41.1

### Patch Changes

- Fixed an issue where the `drift` command's `schema-consistency` rule reported false-positive findings for `oneOf` schemas with a `discriminator`.
  Payloads are validated only against the branch selected by the discriminator value instead of every `oneOf` branch.
  Schemas whose discriminator does not meet Ajv's structural requirements keep the previous behavior.
- Extended the `drift` command's built-in undocumented-header ignore list with `x-amz-`, `x-amzn-` and `x-github-` prefixes, and the `x-hub-signature` / `x-hub-signature-256` webhook signature headers.

## 2.41.0

### Minor Changes

- Added a new built-in rule `security-scopes-defined` that requires every scope used in a security requirement to be defined in the corresponding OAuth2 security scheme.
  The rule supports OpenAPI 2.0/3.x and AsyncAPI 2.6/3.0, suggests the closest defined scope for typos, and has an opt-in `requireScopes` option that requires OAuth2 security requirements to list at least one scope.

### Patch Changes

- Fixed an issue in `respect` where the execution of parent workflow's steps didn't halt after a step that referenced another workflow had failed.
- Fixed an issue where the `cursor` AI provider of the `generate-spec` command sent only the instructions to the model and the operation to refine never reached it.
- Updated @redocly/openapi-core to v2.41.0.
- Updated @redocly/respect-core to v2.41.0.

## 2.40.0

### Minor Changes

- Added an `--ignore-headers` option to the experimental `drift` and `proxy` commands.
  It takes a comma-separated list of header names to skip in undocumented-header checks, and a trailing `*` matches by prefix (for example `x-consumer-*`).
  Use it to silence headers a gateway or proxy adds that are not part of the API contract.
- Added an experimental `generate-spec` command that infers an OpenAPI description from recorded HTTP traffic.

### Patch Changes

- Fixed the `drift` command's `schema-consistency` rule reporting false-positive "Undocumented query parameter" findings for `deepObject`-style query parameters.
  Traffic keys like `namespace[id]=...&namespace[name]=...` are now matched to the documented `namespace` parameter, and the reconstructed object is validated against the parameter schema.
- Fixed an issue where the `drift` command's `schema-consistency` rule reported false-positive request findings for exchanges the server rejected with a `4xx` client error.
  For example: missing required parameter, missing required body, request-body schema mismatch.
  A `4xx` response means the server never accepted the request.
  Validating it against the operation's success-path contract flagged the server's own correct rejection as drift.
  Response-side validation still runs, so a documented error response whose shape differs from reality is still reported.
- Fixed an issue where the `join` command silently dropped path-level `x-*` extensions with non-string values.
- Updated js-yaml from `4.2.0` to `5.2.1`.
  Fixed an issue where strings that look like numbers with underscores (for example `'12_34'`) had quotation marks removed by the `bundle` command.
  These strings stay quoted in the output.

  **Note**: YAML parsing is stricter: a multi-line flow collection whose closing bracket is not indented deeper than its parent key is now a parse error.
  Parse errors are reported at the offending token instead of the end of the document.

- Fixed an issue where the `drift` command's `security-baseline` rule reported false-positive "credential exposure over insecure HTTP transport" warnings for traffic captured against loopback hosts, for example: `localhost`, `*.localhost`, `127.0.0.0/8`, `[::1]`.
  Sandboxed recordings no longer produce transport warnings.
- Fixed an issue where the `bundle` command rewrote internal `$ref`s pointing to other `$ref`s.
  The issue caused AsyncAPI 3 operation `messages` references to point to `components` instead of channel messages.
- Updated @redocly/openapi-core to v2.40.0.

## 2.39.0

### Minor Changes

- Added support for AsyncAPI 3.1.0 descriptions.
- Fixed the `struct` rule to validate the contents of AsyncAPI protocol-specific bindings.
  Added typed definitions for the `sns`, `sqs`, `ibmmq`, `googlepubsub`, `pulsar` and `ros2` bindings.

### Patch Changes

- Updated @redocly/openapi-core to v2.39.0.

## 2.38.0

### Minor Changes

- Added an experimental `drift` command that compares recorded HTTP traffic (HAR, Kong, Nginx/Apache JSON, NDJSON) against an OpenAPI description and reports undocumented endpoints, schema mismatches, and security findings.
- Added an experimental `proxy` command that captures live HTTP traffic through a reverse proxy into a HAR file and optionally validates it against an OpenAPI description in real time.

### Patch Changes

- Updated @redocly/openapi-core to v2.38.0.

## 2.37.0

### Minor Changes

- Added experimental support for linting GraphQL SDL schema files (`.graphql` / `.gql`).

### Patch Changes

- Updated @redocly/openapi-core to v2.37.0.

## 2.36.0

### Minor Changes

- Added a Subresource Integrity (SRI) hash to the Redoc standalone script tag in the HTML produced by `build-docs`, ensuring the script's integrity.

## 2.35.1

### Patch Changes

- Updated `undici` to the `6.27.0` version.

## 2.35.0

### Minor Changes

- Added support for validating Arazzo 1.1.0 descriptions syntax in the `lint` command.
- Added the `spec-step-mutually-exclusive-fields` Arazzo rule to flag steps that use more than one mutually exclusive operation field (`operationId`, `operationPath`, `workflowId`, `channelPath`, or `x-operation`).

## 2.34.0

### Minor Changes

- Improved CLI install speed by bundling the CLI into a dependency-free package.

  **Warning:** The published package no longer ships runtime dependencies in `node_modules`.
  Plugins that relied on importing packages hoisted from the CLI (such as `@redocly/openapi-core`) must now declare those packages as their own dependencies.

## 2.33.2

### Patch Changes

- Fixed a path traversal in the `split` command that might have written files outside the chosen `--outDir`.
- Updated @redocly/openapi-core to v2.33.2.

## 2.33.1

### Patch Changes

- Updated @redocly/openapi-core to v2.33.1.

## 2.33.0

### Minor Changes

- Added the `--component-names-strategy` option to the `bundle` command.
  This option allows a choice of how inline Schema components are named: `basename` (default) or `title` (from each schema's `title` field).

### Patch Changes

- Updated @redocly/openapi-core to v2.33.0.

## 2.32.2

### Patch Changes

- Updated @redocly/respect-core to v2.32.2.

## 2.32.1

### Patch Changes

- Updated @redocly/openapi-core to v2.32.1.

## 2.32.0

### Minor Changes

- Added support for `junit` output in the `lint` command.

### Patch Changes

- Updated @redocly/openapi-core to v2.32.0.

## 2.31.6

### Patch Changes

- Fixed `lint --format=checkstyle` to produce a single combined XML document when multiple APIs are passed to the command, instead of concatenated per-file documents.
- Updated redoc to v2.5.3, styled-components to v6.4.2, and react to v19.2.7.
- Updated @redocly/openapi-core to v2.31.6.

## 2.31.5

### Patch Changes

- Updated the `no-unused-components` rule to validate unused security schemes.
- Pinned the official Docker image base to `node:24-alpine`.
- Fixed the `remove-unused-components` decorator to remove unused security schemes.

  **Warning:** The bundler may now remove more unused components than before.

- Updated @redocly/openapi-core to v2.31.5.

## 2.31.4

### Patch Changes

- Updated @redocly/openapi-core to v2.31.4.

## 2.31.3

### Patch Changes

- Fixed an issue where the Respect command did not honor the `HTTP_PROXY`, `HTTPS_PROXY`, and `NO_PROXY` environment variables when loading remote source descriptions or resolving external `$ref`s.
  Proxy settings are consistently applied during reference resolution as well.
- Updated @redocly/openapi-core to v2.31.3.

## 2.31.2

### Patch Changes

- Fixed the `remove-unused-components` decorator to remove unused components containing `allOf` keyword.

  **Warning:** The bundler may now remove more unused components than before.

- Fixed the `no-unused-components` rule to highlight unused schemas containing `allOf` keyword.
- Updated @redocly/openapi-core to v2.31.2.

## 2.31.1

### Patch Changes

- Updated @redocly/openapi-core to v2.31.1.

## 2.31.0

### Patch Changes

- Updated @redocly/openapi-core to v2.31.0.

## 2.30.6

### Patch Changes

- Fixed hard crash that happened when no API was provided either via the command argument or in the config.
- Updated @redocly/openapi-core to v2.30.6.

## 2.30.5

### Patch Changes

- Fixed a status code mismatch that occurred when using the `--har-output` option in the `respect` command.
- Updated @redocly/openapi-core to v2.30.5.

## 2.30.4

### Patch Changes

- Updated `styled-components` dependency to `6.4.1`.
- Updated @redocly/openapi-core to v2.30.4.

## 2.30.3

### Patch Changes

- Updated `@redocly/ajv` to `v8.18.1`
- Updated @redocly/respect-core to v2.30.3.

## 2.30.2

### Patch Changes

- Improved Redocly config validation: now the config checks for typos in built-in decorator names.
- Updated @redocly/openapi-core to v2.30.2.

## 2.30.1

### Patch Changes

- Increased the default fetch timeout used by the `push` command to better support slower uploads.
- Updated @redocly/openapi-core to v2.30.1.

## 2.30.0

### Patch Changes

- Updated @redocly/openapi-core to v2.30.0.

## 2.29.2

### Patch Changes

- Resolved `GHSA-xq3m-2v4x-88gg` vulnerabilitiy by updating dependency versions.
- Updated @redocly/openapi-core to v2.29.2.

## 2.29.1

### Patch Changes

- Made Respect's JSONPath criteria compliant with RFC 9535.
  **Warning:** This update may affect existing workflows. Please review your usage for compatibility.
- Fixed an issue where discriminator's `mapping` values written as bare local file names were not resolved during build.
- Updated @redocly/openapi-core to v2.29.1.

## 2.29.0

### Minor Changes

- Added new `score` command that analyzes OpenAPI 3.x descriptions and produces an AI Agent Readiness score (0-100).
  Reports normalized subscores, raw per-operation metrics, and top hotspot operations with human-readable explanations. Supports `--format=stylish` (default) and `--format=json` output.

### Patch Changes

- Improved the stability of the `push` command.
- Updated @redocly/openapi-core to v2.29.0.

## 2.28.1

### Patch Changes

- Ordered top-level keys in AsyncAPI documents during bundling for improved consistency and readability.
- Updated @redocly/openapi-core to v2.28.1.

## 2.28.0

### Minor Changes

- Moved the `remove-unused-components` decorator to the post-bundle phase so that components that become unused only after `$ref` resolution are correctly removed.

### Patch Changes

- Fixed an issue where the discriminator's `defaultMapping` property was not resolved when bundling.
- Updated @redocly/openapi-core to v2.28.0.

## 2.27.1

### Patch Changes

- Fixed an issue where `--component-renaming-conflicts-severity` ignored conflicts when different files had components with the same name but different content.

  **Warning:** Autogenrated component names and `$ref` paths in bundled documents may differ from older releases.

- Updated @redocly/openapi-core to v2.27.1.

## 2.27.0

### Minor Changes

- Added support for `junit` output in the `scorecard-classic` command.
- Changed `lint` behavior with the `--generate-ignore-file` option.
  Now `lint` updates only the entries related to the file being linted.
  Other files' entries are unchanged.

### Patch Changes

- Updated @redocly/openapi-core to v2.27.0.

## 2.26.0

### Minor Changes

- Added support for AsyncAPI v2 and v3 in the split command.
- Added `excludedPaths` option to the `no-http-verbs-in-paths` rule, allowing specific paths to be excluded from evaluation.

### Patch Changes

- Fixed the `no-required-schema-properties-undefined` rule to report when a required property is not defined in every `oneOf`/`anyOf` branch.
- Updated @redocly/openapi-core to v2.26.0.

## 2.25.4

### Patch Changes

- Updated handlebars to v4.7.9.
- Updated @redocly/openapi-core to v2.25.4.

## 2.25.3

### Patch Changes

- Fixed multiple issues in the `spec-discriminator-defaultMapping` rule that could cause crashes or incorrect validation results.
  The rule now correctly resolves existing schema names, traverses composite schemas (`allOf`, `anyOf`, `oneOf`) to find required properties, treats `defaultMapping` values as `$ref`s to schemas, resolves `$ref`s correctly across files, and handles cyclic schema dependencies.
- Updated @redocly/respect-core to v2.25.3.

## 2.25.2

### Patch Changes

- Updated `picomatch` dependency to `^4.0.4`.
- Updated @redocly/openapi-core to v2.25.2.

## 2.25.1

### Patch Changes

- Fixed an issue where a message about a missing configuration was shown even though the `--extends` option was provided.
- Updated @redocly/openapi-core to v2.25.1.

## 2.25.0

### Minor Changes

- Added `no-mixed-number-range-constraints` rule for OpenAPI `3.1+`, as well as for AsyncAPI and Arazzo.
  This rule warns when schemas use both `maximum` and `exclusiveMaximum` or both `minimum` and `exclusiveMinimum` keywords.

### Patch Changes

- Fixed an issue where invalid discriminator mapping values could cause linting to fail.
- Resolved high severity audit vulnerabilities by updating dependency versions.
- Updated @redocly/openapi-core to v2.25.0.

## 2.24.1

### Patch Changes

- Downgraded `undici` to resolve an issue where `formData` was being submitted empty.
- Updated @redocly/openapi-core to v2.24.1.

## 2.24.0

### Patch Changes

- Updated @redocly/openapi-core to v2.24.0.

## 2.23.0

### Minor Changes

- Added support of `targets` property in `scorecardClassic`.
  Use this property to override `scorecardClassic` rules for a specific API.

### Patch Changes

- Updated @redocly/openapi-core to v2.23.0.

## 2.22.1

### Patch Changes

- Updated `undici` to the `6.24.1` version to ensure improved performance, security, and compatibility.
- Updated @redocly/openapi-core to v2.22.1.

## 2.22.0

### Minor Changes

- Added support of `checkstyle` format for `scorecard-classic` command.

### Patch Changes

- Extended the `nonEmpty` assertion to support arrays.
  An empty array is now treated as empty during linting.
- Updated @redocly/openapi-core to v2.22.0.

## 2.21.1

### Patch Changes

- Restricted scorecard-classic project URL to the `.redocly.com` domain only.
- Fixed an issue where `join --prefix-components-with-info-prop` would incorrectly rewrite discriminator mapping refs.
  This issue occurred when schema names contained the same substring as the prefix.
- Updated @redocly/openapi-core to v2.21.1.

## 2.21.0

### Minor Changes

- Added a new option to the `filter-in` decorator, allowing to filter through specific target nodes (`PathItem` or `Operation`).
- Added a new option to the `filter-out` decorator, allowing to filter through specific target nodes (`PathItem` or `Operation`).
- Added support for the `NO_PROXY` environment variable.

### Patch Changes

- Updated @redocly/openapi-core to v2.21.0.

## 2.20.5

### Patch Changes

- Updated @redocly/openapi-core to v2.20.5.

## 2.20.4

### Patch Changes

- Improved error messaging when a path parameter referenced via `$ref` is not used in the path.
- Updated @redocly/openapi-core to v2.20.4.

## 2.20.3

### Patch Changes

- Updated @redocly/respect-core to v2.20.3.

## 2.20.2

### Patch Changes

- Add support for data: URLs (RFC 2397) in references.
  The resolver now handles inline base64-encoded and URL-encoded data in $ref fields, allowing schemas and other content to be embedded directly as data URLs.
- Updated @redocly/openapi-core to v2.20.2.

## 2.20.1

### Patch Changes

- Updated `@redocly/ajv` to `v8.18.0`
- Updated @redocly/respect-core to v2.20.1.

## 2.20.0

### Patch Changes

- Updated @redocly/openapi-core to v2.20.0.

## 2.19.2

### Patch Changes

- Fixed an issue where `scorecardClassic` configurations were not resolved.
- Updated @redocly/openapi-core to v2.19.2.

## 2.19.1

### Patch Changes

- Updated @redocly/respect-core to v2.19.1.

## 2.19.0

### Minor Changes

- Added the `spec-querystring-parameters` rule (OpenAPI 3.2).
  This rule enforces that `query` and `querystring` are not mixed in the same operation/path parameter set, and that at most one `querystring` parameter is declared per operation or path.

### Patch Changes

- Fixed an issue where running CLI commands would result in "ReferenceError: React is not defined" message.
- Updated @redocly/respect-core to v2.19.0.

## 2.18.2

### Patch Changes

- Fixed false positive errors in example validation for OpenAPI 3.0.x and OpenAPI 2.x.
- Updated @redocly/openapi-core to v2.18.2.

## 2.18.1

### Patch Changes

- Fixed validation of examples where combining `required` with `readOnly` or `writeOnly` properties would incorrectly generate warnings.
- Updated @redocly/respect-core to v2.18.1.

## 2.18.0

### Patch Changes

- Updated @redocly/openapi-core to v2.18.0.

## 2.17.0

### Minor Changes

- Added support for Media Types in the Components model.

### Patch Changes

- Updated @redocly/openapi-core to v2.17.0.

## 2.16.0

### Minor Changes

- Added a new `--component-renaming-conflicts-severity` option for the `bundle` command to control how naming conflicts are reported when bundling API descriptions with external references.

### Patch Changes

- Redirected bundling problems (such as lint errors and warnings) to `stderr` instead of `stdout` to avoid interfering with the bundled output.
- Updated @redocly/openapi-core to v2.16.0.

## 2.15.2

### Patch Changes

- Fixed an issue where improperly structured OpenAPI examples caused the linter to fail.
- Updated @redocly/openapi-core to v2.15.2.

## 2.15.1

### Patch Changes

- Updated @redocly/openapi-core to v2.15.1.

## 2.15.0

### Patch Changes

- Removed unused `chokidar` dependency.
- Updated @redocly/openapi-core to v2.15.0.

## 2.14.9

### Patch Changes

- Updated @redocly/openapi-core to v2.14.9.

## 2.14.8

### Patch Changes

- Fixed an issue where multi-line lint error messages could break Markdown formatting.
- Updated @redocly/openapi-core to v2.14.8.

## 2.14.7

### Patch Changes

- Updated @redocly/openapi-core to v2.14.7.

## 2.14.6

### Patch Changes

- Updated @redocly/openapi-core to v2.14.6.

## 2.14.5

### Patch Changes

- Added an `ajv` npm alias dependency to satisfy peer dependency requirements and prevent installation warnings.
- Updated @redocly/openapi-core to v2.14.5.

## 2.14.4

### Patch Changes

- Corrected an issue where `Respect` did not properly JSON-encode request bodies for custom content-types containing numbers.
- Updated @redocly/respect-core to v2.14.4.

## 2.14.3

### Patch Changes

- Fixed the `split` command to properly handle root-level paths.
  Previously, the root path `/` was converted to an empty string as a filename, leading to incorrect file structure and broken links.
  Now, it correctly maps to the specified path separator.
- Updated @redocly/openapi-core to v2.14.3.

## 2.14.2

### Patch Changes

- Updated @redocly/openapi-core to v2.14.2.

## 2.14.1

### Patch Changes

- Updated @redocly/openapi-core to v2.14.1.

## 2.14.0

### Patch Changes

- Updated @redocly/respect-core to v2.14.0.

## 2.13.0

### Minor Changes

- Implemented basic support for OpenRPC specification.

### Patch Changes

- Updated @redocly/openapi-core to v2.13.0.

## 2.12.7

### Patch Changes

- Added `scorecard-classic` command to evaluate API descriptions against project scorecard configurations.
- Updated @redocly/openapi-core to v2.12.7.

## 2.12.6

### Patch Changes

- Updated @redocly/openapi-core to v2.12.6.

## 2.12.5

### Patch Changes

- Updated React dependency to avoid vulnerable React version (19.0.0) affected by CVE-2025-55182.
- Updated @redocly/openapi-core to v2.12.5.

## 2.12.4

### Patch Changes

- Fixed a compatibility issue with `HTTP_PROXY` environment variable for the `push` command.
- Updated @redocly/openapi-core to v2.12.4.

## 2.12.3

### Patch Changes

- Updated telemetry implementation to use standardized OpenTelemetry format.
- Updated @redocly/openapi-core to v2.12.3.

## 2.12.2

### Patch Changes

- Fixed an issue where credentials reated by Redocly CLI `login` command were deleted by Redocly VS Code extension when opening VS Code.
- Updated @redocly/openapi-core to v2.12.2.

## 2.12.1

### Patch Changes

- Fixed an issue where multiple `--mtls` options in the Respect command did not merge as expected.
- Updated @redocly/openapi-core to v2.12.1.

## 2.12.0

### Minor Changes

- Added OpenAPI 3.2 XML modeling support.

### Patch Changes

- Fixed an issue where the `no-required-schema-properties-undefined` caused a crash when encountering unresolved `$ref`s.
- Updated @redocly/openapi-core to v2.12.0.

## 2.11.1

### Patch Changes

- Fixed an issue where the content of `$ref`s inside example values was erroneously resolved during bundling and linting.
- Fixed `no-invalid-media-type-examples` for schemas using `anyOf`/`oneOf`.
- Updated @redocly/openapi-core to v2.11.1.

## 2.11.0

### Patch Changes

- Updated @redocly/openapi-core to v2.11.0.

## 2.10.0

### Patch Changes

- Updated @redocly/openapi-core to v2.10.0.

## 2.9.0

### Patch Changes

- Fixed an issue where the `mount-path` option was not validated, leading to errors when used with an empty path or a path identical to the project path.
- Updated @redocly/openapi-core to v2.9.0.

## 2.8.0

### Minor Changes

- Added the `no-invalid-schema-examples` and `no-invalid-parameter-examples` to the `recommended` ruleset.
  Added the `no-duplicated-tag-names` to the `spec` ruleset.
- Added configuration of Respect mTLS certificates on a per-domain basis.

### Patch Changes

- Updated @redocly/openapi-core to v2.8.0.

## 2.7.1

### Patch Changes

- Applied proxy settings during Respect execution.
- Updated @redocly/openapi-core to v2.7.1.

## 2.7.0

### Patch Changes

- Updated @redocly/openapi-core to v2.7.0.

## 2.6.0

### Minor Changes

- Added new rules for validating OpenAPI 3.2 description files: `spec-no-invalid-tag-parents`, `spec-example-values`, `spec-discriminator-defaultMapping`, and `spec-no-invalid-encoding-combinations`.
  Deprecated the `no-example-value-and-externalValue` rule in favor of `spec-example-values`.

### Patch Changes

- Updated @redocly/openapi-core to v2.6.0.

## 2.5.1

### Patch Changes

- Fixed an issue where the `no-http-verbs-in-paths` rule was incorrectly flagging path names containing the verb `query`.
- Updated @redocly/openapi-core to v2.5.1.

## 2.5.0

### Minor Changes

- Added response size to the `Respect` terminal and JSON file outputs.

### Patch Changes

- Updated @redocly/respect-core to v2.5.0.

## 2.4.0

### Minor Changes

- Added the `no-secrets-masking` option to the respect command, allowing raw (unmasked) output to be generated.

### Patch Changes

- Updated @redocly/respect-core to v2.4.0.

## 2.3.1

### Patch Changes

- Fixed an issue where JSONPath-based success criteria did not support property names with hyphens in `Respect`.
- Updated @redocly/openapi-core to v2.3.1.

## 2.3.0

### Minor Changes

- Added basic support for **OpenAPI 3.2** specification.

### Patch Changes

- Updated @redocly/openapi-core to v2.3.0.

## 2.2.3

### Patch Changes

- Fixed an issue where the Respect workflow separator did not render correctly in GitHub CI environments.
- Added support for the `verbose` option in the `login` command to provide additional output during authentication.
- Updated @redocly/respect-core to v2.2.3.

## 2.2.2

### Patch Changes

- Resolved an issue with CLI dependencies to ensure proper package resolution.
- Updated @redocly/openapi-core to v2.2.2.

## 2.2.1

### Patch Changes

- Fixed an issue where the `remove-unused-components` decorator was not functioning when configured at the API level.
- Updated @redocly/openapi-core to v2.2.1.

## 2.2.0

### Minor Changes

- Adjusted the calculation of Respect's workflow-level `totalTimeMs` to sum the network request times of all steps.

### Patch Changes

- Updated @redocly/respect-core to v2.2.0.

## 2.1.5

### Patch Changes

- Improved the message format for Respect's `status code check`.
- Fixed handling of input parameters when invoking step target workflows in Respect.
- Updated @redocly/respect-core to v2.1.5.

## 2.1.4

### Patch Changes

- Fixed undefined variable used in the `remove-unused-components` decorator, which prevented an invalid reference error from being reported.
- Updated @redocly/openapi-core to v2.1.4.

## 2.1.3

### Patch Changes

- Updated authentication logic to get the residency from `scorecard.fromProjectUrl`.
- Updated @redocly/openapi-core to v2.1.3.

## 2.1.2

### Patch Changes

- Updated @redocly/openapi-core to v2.1.2.

## 2.1.1

### Patch Changes

- Updated @redocly/openapi-core to v2.1.1.

## 2.1.0

### Minor Changes

- Updated authentication logic to ensure consistency with the VS Code extension's behavior.

### Patch Changes

- Improved error reporting and handling for Digest authentication failures in Respect. Now users receive clearer feedback when required headers or status codes are missing.
- Fixed `push` and `push-status` commands mistakenly requiring the `--max-execution-time` option.
- Fixed an issue where wildcard file patterns were not recognized in the Docker image.
- Updated @redocly/respect-core to v2.1.0.

## 2.0.8

### Patch Changes

- Updated @redocly/openapi-core to v2.0.8.

## 2.0.7

### Patch Changes

- Improved Respect verbose logs to display response headers.
- Updated @redocly/respect-core to v2.0.7.

## 2.0.6

### Patch Changes

- Fixed an issue where files specified in decorators parameters were not always resolved correctly.
  The resolution logic now properly locates the specified files relative to the config file for `info-description-override`, `media-type-examples-override`, `operation-description-override`, and `tag-description-override` decorators.
- Improved messaging to clarify when API alias configuration is implicitly applied during linting or bundling by filename.
- Updated the `retryAfter` property in Respect to use seconds (instead of milliseconds) for consistency with the Arazzo specification.
- Updated @redocly/openapi-core to v2.0.6.

## 2.0.5

### Patch Changes

- Fixed an issue where the root config was not properly merged with the `apis` config.
- Resolved an issue that caused configuration parsing to fail when the config value was set to `null`.
- Improved `join` command server handling for specifications with differing servers.
  **Warning**: this change may break workflows that relied on root-level server inheritance.
- Updated @redocly/respect-core to v2.0.5.

## 2.0.4

### Patch Changes

- Fixed an issue where the `openapi` config options were ignored when running the `build-docs` command.
- Ensure `externalRefResolver` option is correctly passed to nested workflow contexts.
- Updated @redocly/respect-core to v2.0.4.

## 2.0.3

### Patch Changes

- Fixed type definitions for Respect `input` and `server` options to support both string and string[] values.
- Fixed binary response data in `Respect` results by properly encoding it as base64.
- Updated @redocly/respect-core to v2.0.3.

## 2.0.2

### Patch Changes

- Made `executionTimeout` parameter optional in the `run` function exported from `respect-core`.
- Updated @redocly/respect-core to v2.0.2.

## 2.0.1

### Patch Changes

- Fixed an issue where the `no-required-schema-properties-undefined` rule incorrectly resolved nested `$ref`s relative to the file in which they were defined.
- Fixed an issue where multipart form-data parameters were not properly resolved and evaluated before sending requests.
- Updated @redocly/openapi-core to v2.0.1.

## 2.0.0

### Major Changes

- Removed backward compatibility for the `spec` rule. Use `struct` instead.
- Removed support for the deprecated `apiDefinitions` option in the Redocly config. Use `apis` instead.
  Removed the `labels` field within the `apis` section, which was associated with the legacy Redocly API Registry product.
- Removed support for default config file names other than `redocly.yaml`.
- Removed support for the deprecated `features.openapi` and `features.mockServer` configuration options. Use `openapi` and `mockServer` directly instead.
- Removed backward compatibility for the deprecated `lint` and `styleguide` options in the Redocly config.
  Use `rules`, `decorators` and other related options on the root level instead.
- Removed the deprecated `disallowAdditionalProperties` option support in rules. Use `allowAdditionalProperties` instead.
- Removed support for the deprecated `theme` property of Redocly config.
  All the properties of `theme` are now available in the config root.
- Removed the deprecated `path-excludes-patterns` and `info-license-url` rules.
- Removed the deprecated `undefined` assertion. Use `defined` instead.
- Removed support for the legacy Redocly API Registry in favor of the new Reunite platform.
  Reunite provides improved API management capabilities and better integration with Redocly's tooling ecosystem.
  Migrated the `login` and `push` commands to work exclusively with Reunite.
  Removed the `preview-docs` command as part of platform modernization.
  Use the `preview` command instead.
- Removed support for the deprecated `referenceDocs` option, which was related to the legacy Reference docs product.
- Removed support for the deprecated `assert/` prefix in configurable rules. Use `rule/` prefix instead.
- Migrated the codebase to ES Modules from CommonJS, bringing improved code organization and better support for modern JavaScript features.
  Update to Node.js version 20.19.0+, 22.12.0+, or 23+.

### Minor Changes

- Added `x-security` extension for Respect that enables secure handling of authentication in Arazzo workflows.
  Use this extension to:

  - Define security schemes at the step level using either predefined schemes or inline definitions
  - Pass values of secrets (passwords, tokens, API keys)
  - Support multiple authentication types including API Key (query, header, or cookie), Basic Authentication, Bearer Token, Digest Authentication, OAuth2, and OpenID Connect
  - Automatically transform security parameters into appropriate HTTP headers or query parameters

- Added environment variable support for CLI arguments using Yargs `.env()` method to parse environment variables with matching prefixes.
- Added validation for JSON Schema format.
- Extracted `nullable` validation from the `struct` rule into a new `nullable-type-sibling` rule for OpenAPI 3.0. This allows users to disable `nullable` validation separately from other structural checks.
- Configured the `spec` ruleset for OpenAPI, AsyncAPI, Arazzo, and Overlay specifications.
  This ruleset is designed to strictly follow the specifications.
- Added the `no-duplicated-tag-names` rule to check for duplications in the `tags` field in API descriptions.
- Enabled `no-required-schema-properties-undefined`, `no-schema-type-mismatch`, and `no-enum-type-mismatch` rules for **AsyncAPI** and **Arazzo** specifications.
  Adjusted the rules' severities in the `recommended` and `minimal` rulesets. Refer to the following table:

  | Rule \ Ruleset                          | recommended       | minimal         |
  | --------------------------------------- | ----------------- | --------------- |
  | no-required-schema-properties-undefined | `off` -> `warn`   | `off` -> `warn` |
  | no-enum-type-mismatch                   | `error`           | `warn`          |
  | no-schema-type-mismatch                 | `warn` -> `error` | `off` -> `warn` |

- Implemented automatic masking of sensitive fields (such as tokens and passwords) in response bodies to enhance security and prevent accidental exposure of secrets in logs and outputs.
- Added new CLI options for the `respect` command to improve test execution control.

### Patch Changes

- Fixed plugins validation in config files referenced in the `extends` section.
- Fixed `no-undefined-server-variable` crash when encountering `null` values in the server list.
- Refactored `@redocly/respect-core` to eliminate Node.js-specific dependencies, improving cross-platform compatibility.
- Updated Redoc to v2.5.0.
- Fixed alias detection when using `--config` from a different folder than the current working directory.
- Resolved an issue where `dotenv@16.6.0` injected an unintended message into the output.
- Fixed Redocly CLI to correctly read `residency` from the Redocly configuration file.
- Improved Respect's error handling when server URLs are missing from both OpenAPI descriptions and CLI options.
- Updated @redocly/respect-core to v2.0.0.

## 2.0.0-next.10

### Major Changes

- Removed support for the deprecated `theme` property of Redocly config.
  All the properties of `theme` are now available in the config root.

### Patch Changes

- Updated @redocly/openapi-core to v2.0.0-next.10.

## 2.0.0-next.9

### Patch Changes

- Refactored `@redocly/respect-core` to eliminate Node.js-specific dependencies, improving cross-platform compatibility.
- Updated @redocly/openapi-core to v2.0.0-next.9.

## 2.0.0-next.8

### Major Changes

- Removed support for default config file names other than `redocly.yaml`.

### Minor Changes

- Enabled `no-required-schema-properties-undefined`, `no-schema-type-mismatch`, and `no-enum-type-mismatch` rules for **AsyncAPI** and **Arazzo** specifications.
  Adjusted the rules' severities in the `recommended` and `minimal` rulesets. Refer to the following table:

  | Rule \ Ruleset                          | recommended       | minimal         |
  | --------------------------------------- | ----------------- | --------------- |
  | no-required-schema-properties-undefined | `off` -> `warn`   | `off` -> `warn` |
  | no-enum-type-mismatch                   | `error`           | `warn`          |
  | no-schema-type-mismatch                 | `warn` -> `error` | `off` -> `warn` |

### Patch Changes

- Fixed plugins validation in config files referenced in the `extends` section.
- Updated @redocly/openapi-core to v2.0.0-next.8.

## 2.0.0-next.7

### Patch Changes

- Updated @redocly/openapi-core to v2.0.0-next.7.

## 2.0.0-next.6

### Patch Changes

- Updated @redocly/openapi-core to v2.0.0-next.6.

## 2.0.0-next.5

### Major Changes

- Removed the deprecated `path-excludes-patterns` and `info-license-url` rules.

### Patch Changes

- Updated @redocly/openapi-core to v2.0.0-next.5.

## 2.0.0-next.4

### Minor Changes

- Added validation for JSON Schema format.

### Patch Changes

- Updated @redocly/openapi-core to v2.0.0-next.4.

## 2.0.0-next.3

### Minor Changes

- Configured the `spec` ruleset for OpenAPI, AsyncAPI, Arazzo, and Overlay specifications.
  This ruleset is designed to strictly follow the specifications.

### Patch Changes

- Updated @redocly/openapi-core to v2.0.0-next.3.

## 2.0.0-next.2

### Patch Changes

- Resolved an issue where `dotenv@16.6.0` injected an unintended message into the output.
- Updated @redocly/openapi-core to v2.0.0-next.2.

## 2.0.0-next.1

### Minor Changes

- Extracted `nullable` validation from the `struct` rule into a new `nullable-type-sibling` rule for OpenAPI 3.0. This allows users to disable `nullable` validation separately from other structural checks.
- Added the `no-duplicated-tag-names` rule to check for duplications in the `tags` field in API descriptions.
- Implemented automatic masking of sensitive fields (such as tokens and passwords) in response bodies to enhance security and prevent accidental exposure of secrets in logs and outputs.

### Patch Changes

- Updated @redocly/openapi-core to v2.0.0-next.1.

## 2.0.0-next.0

### Major Changes

- Removed backward compatibility for the `spec` rule. Use `struct` instead.
- Removed support for the deprecated `apiDefinitions` option in the Redocly config. Use `apis` instead.
  Removed the `labels` field within the `apis` section, which was associated with the legacy Redocly API Registry product.
- Removed support for the deprecated `features.openapi` and `features.mockServer` configuration options. Use `openapi` and `mockServer` directly instead.
- Removed backward compatibility for the deprecated `lint` and `styleguide` options in the Redocly config.
  Use `rules`, `decorators` and other related options on the root level instead.
- Removed the deprecated `disallowAdditionalProperties` option support in rules. Use `allowAdditionalProperties` instead.
- Removed the deprecated `undefined` assertion. Use `defined` instead.
- Removed support for the legacy Redocly API Registry in favor of the new Reunite platform.
  Reunite provides improved API management capabilities and better integration with Redocly's tooling ecosystem.
  Migrated the `login` and `push` commands to work exclusively with Reunite.
  Removed the `preview-docs` command as part of platform modernization.
  Use the `preview` command instead.
- Removed support for the deprecated `referenceDocs` option, which was related to the legacy Reference docs product.
- Removed support for the deprecated `assert/` prefix in configurable rules. Use `rule/` prefix instead.
- Migrated the codebase to ES Modules from CommonJS, bringing improved code organization and better support for modern JavaScript features.
  Update to Node.js version 20.19.0+, 22.12.0+, or 23+.

### Minor Changes

- Added `x-security` extension for Respect that enables secure handling of authentication in Arazzo workflows.
  Use this extension to:

  - Define security schemes at the step level using either predefined schemes or inline definitions
  - Pass values of secrets (passwords, tokens, API keys)
  - Support multiple authentication types including API Key (query, header, or cookie), Basic Authentication, Bearer Token, Digest Authentication, OAuth2, and OpenID Connect
  - Automatically transform security parameters into appropriate HTTP headers or query parameters

- Added environment variable support for CLI arguments using Yargs `.env()` method to parse environment variables with matching prefixes.
- Added new CLI options for the `respect` command to improve test execution control.

### Patch Changes

- Fixed `no-undefined-server-variable` crash when encountering `null` values in the server list.
- Updated Redoc to v2.5.0.
- Fixed alias detection when using `--config` from a different folder than the current working directory.
- Fixed Redocly CLI to correctly read `residency` from the Redocly configuration file.
- Improved Respect's error handling when server URLs are missing from both OpenAPI descriptions and CLI options.
- Updated @redocly/respect-core to v2.0.0-next.0.

## 1.34.2

### Patch Changes

- Updated @redocly/openapi-core to v1.34.2.

## 1.34.1

### Patch Changes

- Improved OpenTelemetry data serialization.
- Updated @redocly/respect-core to v1.34.1.

## 1.34.0

### Minor Changes

- Added global execution timeout timer to `respect` command execution to prevent infinite test runs. You can configure this timer using the `RESPECT_TIMEOUT` environment variable (defaults to 1 hour).

### Patch Changes

- Updated @redocly/respect-core to v1.34.0.

## 1.33.1

### Patch Changes

- Fixed `generate-arazzo` command to properly handle output file paths. The `output-file` parameter must have a value when provided.
- Updated @redocly/respect-core to v1.33.1.

## 1.33.0

### Minor Changes

- Added support for generating workflows from OpenAPI operations without operationIds. The `generate-arazzo` command now automatically generates operationPaths using the URL pattern: `{$sourceDescriptions.<name>.url}#/paths/<path>/<method>`.

### Patch Changes

- Updated @redocly/respect-core to v1.33.0.

## 1.32.2

### Patch Changes

- Fixed step execution to respect severity levels when handling step failures. Previously, steps would always break workflow execution on failure when onFailure is omitted, but now they properly consider the configured severity level (e.g., `warn` | `off` severity allows subsequent steps to execute).
- Updated @redocly/openapi-core to v1.32.2.

## 1.32.1

### Patch Changes

- Added support for `basic`, `bearer`, and `apiKey` security schemes in workflow generation with `generate-arazzo` command.
- Updated @redocly/openapi-core to v1.32.1.

## 1.32.0

### Minor Changes

- Added support for linting, preprocessors, decorators, and type extensions for Overlay v1 documents.

### Patch Changes

- Updated OAS3 Schema type definition to correct `type` keyword enum, removed `null`.
- Fixed an issue where JSON logs did not properly capture data from nested external workflows.
- Updated @redocly/openapi-core to v1.32.0.

## 1.31.3

### Patch Changes

- Updated @redocly/openapi-core to v1.31.3.

## 1.31.2

### Patch Changes

- Fixed `sourceDescription` name generation in `generate-arazzo` command when using OpenAPI files that contain multiple periods "." in their filenames.
- Updated @redocly/respect-core to v1.31.2.

## 1.31.1

### Patch Changes

- Added the missing `respect-core` import in Redocly CLI package.
- Updated @redocly/openapi-core to v1.31.1.

## 1.31.0

### Minor Changes

- Added the `generate-arazzo` command to scaffold Arazzo description templates out of OpenAPI descriptions.
- Added the `respect` command to test APIs against Arazzo description files.

### Patch Changes

- Updated @redocly/openapi-core to v1.31.0.

## 1.30.0

### Minor Changes

- Added [OAuth 2.0 Device authorization flow](https://datatracker.ietf.org/doc/html/rfc8628) that enables users to authenticate through Reunite API.

### Patch Changes

- Updated `operation-tag-defined` built-in rule to verify tags are defined on the operation prior to matching them to a global tag.
- Updated @redocly/openapi-core to v1.30.0.

## 1.29.0

### Minor Changes

- Added typings and interfaces for Overlay Specification v1.0.0.

### Patch Changes

- Fixed a problem where the `split` command produced backslashes instead of forward slashes in `$ref`s on Windows.
- Fixed an issue where the `no-invalid-media-type-examples` rule crashed instead of reporting an error when it failed to resolve an example from a $ref.
- Updated @redocly/openapi-core to v1.29.0.

## 1.28.5

### Patch Changes

- Fixed an issue where the `build-docs` command produced incorrect output.
- Updated @redocly/openapi-core to v1.28.5.

## 1.28.4

### Patch Changes

- Fixed an issue where the `build-docs` command failed when React 19 was installed in the project folder.
- Updated @redocly/openapi-core to v1.28.4.

## 1.28.3

### Patch Changes

- Updated @redocly/openapi-core to v1.28.3.

## 1.28.2

### Patch Changes

- Updated @redocly/openapi-core to v1.28.2.

## 1.28.1

### Patch Changes

- Updated @redocly/openapi-core to v1.28.1.

## 1.28.0

### Minor Changes

- Switched to using native `fetch` API instead of `node-fetch` dependency, improving performance and reducing bundle size.

### Patch Changes

- Updated @redocly/openapi-core to v1.28.0.

## 1.27.2

### Patch Changes

- Updated the `sideNavStyle` configuration schema to include the `path-only` option.
- Updated @redocly/openapi-core to v1.27.2.

## 1.27.1

### Patch Changes

- Fixed an issue where running the `preview` command failed because one of its dependencies could not be resolved.
  The issue occurred when Realm was not installed in the `node_modules` of the project.
- Updated @redocly/openapi-core to v1.27.1.

## 1.27.0

### Minor Changes

- Added the ability to override default problem messages for built-in rules.

### Patch Changes

- Fixed an issue where `apis`' root in `redocly.yaml` was not resolved properly when the value of `root` was a URL.
- Updated the Redocly CLI command `redocly build-docs` to use `stdout` instead of `stderr` for simple logs.
- Updated @redocly/openapi-core to v1.27.0.

## 1.26.1

### Patch Changes

- Fixed an issue where an API alias's root path might be resolved incorrectly for configuration files located outside the root folder.
- Updated @redocly/openapi-core to v1.26.1.

## 1.26.0

### Minor Changes

- Introduced the `struct` rule and deprecated the `spec` rule.
  Added the `spec` ruleset, which enforces compliance with the specifications.

### Patch Changes

- Fixed an issue where the CLI would fail to run on Windows due to a breaking change in the Node.js API.
- Fixed an issue where `join` would throw an error when a glob pattern was provided.
- Updated `sourceDescriptions` to enforce a valid type field, ensuring compliance with the Arazzo specification.
- Updated @redocly/openapi-core to v1.26.0.

## 1.25.15

### Patch Changes

- Clarified usage of the `--output` option in the `bundle` command.
- Updated @redocly/openapi-core to v1.25.15.

## 1.25.14

### Patch Changes

- Resolved an issue where overrides for the severity of configurable rules were ignored.
- Updated @redocly/openapi-core to v1.25.14.

## 1.25.13

### Patch Changes

- Added the possibility to skip configurable rules using the `--skip-rule` option.
- Updated @redocly/openapi-core to v1.25.13.

## 1.25.12

### Patch Changes

- Fixed an issue where valid Redocly tokens were not recognized.
- Updated @redocly/openapi-core to v1.25.12.

## 1.25.11

### Patch Changes

- Fixed an issue with the `remove-x-internal` decorator where bundling API descriptions containing discriminators could fail when using **Node.js** v17 or earlier.
- Fixed API descriptions bundling. Previously, schemas containing nulls in examples were causing failures.
- Updated @redocly/openapi-core to v1.25.11.

## 1.25.10

### Patch Changes

- Fixed `component-name-unique` problems to include correct location.
- Fixed the `remove-x-internal` decorator, which was not removing the reference in the corresponding discriminator mapping while removing the original `$ref`.
- Updated @redocly/openapi-core to v1.25.10.

## 1.25.9

### Patch Changes

- Updated @redocly/openapi-core to v1.25.9.

## 1.25.8

### Patch Changes

- Added the `REDOCLY_SUPPRESS_UPDATE_NOTICE` environment variable so that users can skip version updates.
- Fixed bundling with the `--dereferenced` option. Previously, references to external files were not substituted with references to components, causing them to become invalid.
- Fixed an issue where using `externalValue` as a property name was causing the API description validation process to fail.
- Updated @redocly/openapi-core to v1.25.8.

## 1.25.7

### Patch Changes

- Updated redoc to v2.2.0.
- Removed the support of the `x-inherit` extension for Arazzo description files.
- Updated @redocly/openapi-core to v1.25.7.

## 1.25.6

### Patch Changes

- Changed the `x-operation` extension in Arazzo, enabling users to make requests with this extension without an API description file.
- Removed the support of the `x-parameters` extension for Arazzo description files.
- Updated @redocly/openapi-core to v1.25.6.

## 1.25.5

### Patch Changes

- Fixed an issue where the bundle command did not resolve links in `externalValue`.
- Fixed an issue where the plugins in external NPM packages could not be resolved if the CLI package was installed globally.
- Updated @redocly/openapi-core to v1.25.5.

## 1.25.4

### Patch Changes

- Added a warning message to the `push` and `push-status` commands to notify users about upcoming or ongoing resource deprecation.
- Updated @redocly/openapi-core to v1.25.4.

## 1.25.3

### Patch Changes

- Updated @redocly/openapi-core to v1.25.3.

## 1.25.2

### Patch Changes

- Fixed `camelCase` assertion for single-letter values.
- Updated @redocly/openapi-core to v1.25.2.

## 1.25.1

### Patch Changes

- Added additional checks to `criteria-unique` Arazzo rule.
- Updated @redocly/openapi-core to v1.25.1.

## 1.25.0

### Minor Changes

- Added a cache for resolved plugins to ensure that plugins are only instantiated once during a single execution.

### Patch Changes

- Updated @redocly/openapi-core to v1.25.0.

## 1.24.0

### Minor Changes

- Added Respect and Arazzo rules: `no-criteria-xpath`, `no-actions-type-end`, `criteria-unique`.

### Patch Changes

- Fixed an issue where custom rules were not applied to Arazzo descriptions.
- Updated @redocly/openapi-core to v1.24.0.

## 1.23.1

### Patch Changes

- Fixed a bug where bundling multiple API description files specified as CLI arguments, along with the `--output` option, stored the result in a single file instead of a folder.
- Updated @redocly/openapi-core to v1.23.1.

## 1.23.0

### Minor Changes

- Added support for the `output` option in the per-API configuration so that the destination file can be specified in configuration.

### Patch Changes

- Fixed the absolute path for importing plugins in Windows.
- Added the ability to run the `eject` command without specifying components, which displays a selectable list of all available components.
- Updated @redocly/openapi-core to v1.23.0.

## 1.22.1

### Patch Changes

- Updated @redocly/openapi-core to v1.22.1.

## 1.22.0

### Minor Changes

- Updated the Arazzo validation types for workflows input, parameter objects, and criteria to match the specification.
- Added Arazzo rulesets so that users can customize their linting rules for this format.

### Patch Changes

- Updated @redocly/openapi-core to v1.22.0.

## 1.21.1

### Patch Changes

- Updated @redocly/openapi-core to v1.21.1.

## 1.21.0

### Minor Changes

- Added the `eject` and `translate` commands for use with the new Reunite-hosted product family.

### Patch Changes

- Updated @redocly/openapi-core to v1.21.0.

## 1.20.1

### Patch Changes

- Get more helpful error messages when there's a problem importing a plugin.
- Updated @redocly/openapi-core to v1.20.1.

## 1.20.0

### Minor Changes

- Added support for ESM plugins and importing of plugins directly from npm package: `@vendor/package/plugin.js` instead of `./node_modules/@vendor/package/plugin.js`.
- Added `info-license-strict` rule as a replacement of the `info-license-url` to support the OpenAPI 3.1 changes to allow identifier or URL license details.
- Changed plugins format to export a function instead of an object for compatibility with other Redocly products. The backwards compatibility with an old format of plugins is maintained.

### Patch Changes

- Added support for webhooks in stats and fixed a crash that occurred when tags were not included in webhooks.
- Updated @redocly/openapi-core to v1.20.0.

## 1.19.0

### Minor Changes

- Added support for AsyncAPI 3.0 description linting.

### Patch Changes

- Fixed an issue where `patternProperties` incorrectly caused linting errors due to a missing `PatternProperties` node.
- Updated @redocly/openapi-core to v1.19.0.

## 1.18.1

### Patch Changes

- Allowed the `theme.openapi` configuration option to accept settings specific to Redoc 2.x and earlier.
- Fixed an issue in the OpenAPI `spec` rule where `dependentSchemas` was parsed as an array.
  It is now correctly parsed as a map.
- Fixed bundling of `$refs` inside `patternProperties`.
- Updated AsyncAPI v2 typings to abide by JSON Schema draft-07 specification.
- Updated @redocly/openapi-core to v1.18.1.

## 1.18.0

### Minor Changes

- Added support for Arazzo description linting.

### Patch Changes

- Removed `additionalItems` from OAS 3.0.x typings. This keyword is not supported by the specification.
- Updated @redocly/openapi-core to v1.18.0.

## 1.17.1

### Patch Changes

- Added JSON Schema draft 2019-09+ validation keyword - `dependentRequired`.
- Updated @redocly/openapi-core to v1.17.1.

## 1.17.0

### Minor Changes

- Changed resolution process to include extendedTypes and plugins before linting.

### Patch Changes

- Added support for the `contentSchema` keyword to parse as a schema instance.
- Replace path items emoji with 🔀 so the width is consistent.
- Updated @redocly/openapi-core to v1.17.0.

## 1.16.0

### Minor Changes

- Users can run the CLI tool behind a proxy by using `HTTP_PROXY` or `HTTPS_PROXY` environment variables to configure the proxy settings.

### Patch Changes

- Updated @redocly/openapi-core to v1.16.0.

## 1.15.0

### Minor Changes

- Made `redocly.yaml` validation consistent with the general Redocly config.

### Patch Changes

- Updated Redoc to v2.1.5.
- Fixed `no-invalid-media-type-examples`, `no-invalid-parameter-examples`, and `no-invalid-schema-examples` rules which allowed falsy example values to pass for any schema.
- Updated @redocly/openapi-core to v1.15.0.

## 1.14.0

### Minor Changes

- Added the ability to exclude some operations or entire paths from the `security-defined` rule.

### Patch Changes

- Improved error messages.
- Updated @redocly/openapi-core to v1.14.0.

## 1.13.0

### Minor Changes

- Added support for the linting command to output markdown format.

### Patch Changes

- Updated @redocly/openapi-core to v1.13.0.

## 1.12.2

### Patch Changes

- Updated @redocly/openapi-core to v1.12.2.

## 1.12.1

### Patch Changes

- Updated @redocly/openapi-core to v1.12.1.

## 1.12.0

### Minor Changes

- Added return values for the `push` and `push-status` commands.

### Patch Changes

- Fixed handling of wildcards on Windows ([#1521](https://github.com/Redocly/redocly-cli/issues/1521)).
- Updated @redocly/openapi-core to v1.12.0.

## 1.11.0

### Minor Changes

- Removed additional operations from the `join` command; use `lint` and/or `bundle` for operations such as `lint` and `decorate`.
- Removed lint support from the bundle command to support a wider range of use cases. Users should update to [run lint and bundle separately](https://redocly.com/docs/cli/guides/lint-and-bundle/).
- Added support for a `github-actions` output format for the `lint` command to annotate reported problems on files when used in a GitHub Actions workflow.

### Patch Changes

- Fixed [`no-invalid-media-type-examples`](https://redocly.com/docs/cli/rules/no-invalid-media-type-examples/) rule `externalValue` example validation.
- Updated @redocly/openapi-core to v1.11.0.

## 1.10.6

### Patch Changes

- Added `check-config` command to validate a Redocly configuration file.
- Updated @redocly/openapi-core to v1.10.6.

## 1.10.5

### Patch Changes

- Updated license text for date and organization naming accuracy.
- Updated @redocly/openapi-core to v1.10.5.

## 1.10.4

### Patch Changes

- Fixed a problem with the `preview` command crashing on Windows by adding operating system detection for the correct `npx` executable to use.
- Updated @redocly/openapi-core to v1.10.4.

## 1.10.3

### Patch Changes

- Reverted "Users can run the CLI tool behind a proxy by using HTTP_PROXY or HTTPS_PROXY environment variables to configure the proxy settings" temporary.
- Updated @redocly/openapi-core to v1.10.3.

## 1.10.2

### Patch Changes

- Users can run the CLI tool behind a proxy by using `HTTP_PROXY` or `HTTPS_PROXY` environment variables to configure the proxy settings.
- Updated @redocly/openapi-core to v1.10.2.

## 1.10.1

### Patch Changes

- Updated @redocly/openapi-core to v1.10.1.

## 1.10.0

### Minor Changes

- Users can run the CLI tool behind a proxy by using `HTTP_PROXY` or `HTTPS_PROXY` environment variables to configure the proxy settings.

### Patch Changes

- Added inflection to the `join` command so that `--prefix-components-with-info-prop` replaces spaces with underscores to create less confusing $refs.
- Updated @redocly/openapi-core to v1.10.0.

## 1.9.1

### Patch Changes

- Adds support for using logical AND for the security schema so that the `join` command generates the correct schema.
- Fixed a bug with resolving $refs to file names that contain the hash symbol.
- Fixed a problem where the `join` command did not process schemas containing `null` values when the `--prefix-components-with-info-prop` option was used.'
- Updated @redocly/openapi-core to v1.9.1.

## 1.9.0

### Minor Changes

- - Removed descriptions adding for x-tagGroups for the `join` command. Descriptions in x-tagGroups are not supported and cause errors on linting.
  - Updated `info.title` to be used as a name in x-tagGroups instead of a file name for the `join` command, so you can now join files with the same names.
- Added new `no-required-schema-properties-undefined` rule to check if each required schema property is defined.

### Patch Changes

- Fixed an issue where using the `--prefix-components-with-info-prop` option with the `join` command caused `$refs` to include duplicated prefixes.
- Fixed an issue where `$ref`s ending in `#` (instead of `#/`) would break the application.
- Updated @redocly/openapi-core to v1.9.0.

## 1.8.2

### Patch Changes

- Added markdown format option to stats command for use with GitHub job summaries.
- Fixed an issue with the `push` command, when `destination` option does not work without specifying it in `redocly.yaml`.
- Updated @redocly/openapi-core to v1.8.2.

## 1.8.1

### Patch Changes

- Added git to the docker image, so the push command can use git metadata.
- Updated @redocly/openapi-core to v1.8.1.

## 1.8.0

### Minor Changes

- Added a `push` and `push-status` command for use with future Redocly products.

### Patch Changes

- Updated @redocly/openapi-core to v1.8.0.

## 1.7.0

### Minor Changes

- Added a `preview` command that starts a local preview server for Redocly projects that use products that are currently in a pre-release stage.

### Patch Changes

- Fixed an issue with resolving references after splitting API descriptions written in the json format.
- Added filename extension support for more `x-codeSamples` languages.
- Fixed a problem where the linter incorrectly returned an error for valid examples that contain references.
- Updated @redocly/openapi-core to v1.7.0.

## 1.6.0

### Minor Changes

- Added the ability to use `$ref` in the Redocly config file. This ability allows users to split up big config files and maintain their constituent parts independently.

### Patch Changes

- Deprecated `--lint` option in the `join` command. The options are marked for removal in a future release. Use the [lint command](https://redocly.com/docs/cli/commands/lint/) separately to lint your APIs.
- Updated @redocly/openapi-core to v1.6.0.

## 1.5.0

### Minor Changes

- Added new rule `array-parameter-serialization` to require that serialization parameters `style` and `explode` are present on array parameters.

### Patch Changes

- Deprecated lint-related options in the `bundle` command. The options are going to be removed in the subsequent releases.
  Use the [lint command](https://redocly.com/docs/cli/commands/lint/) separately to lint your APIs before bundling.
- Updated Redoc to v2.1.3.
- Updated @redocly/openapi-core to v1.5.0.

## 1.4.1

### Patch Changes

- Fixed an issue with resolving the `node-fetch` package by explicitly adding the missing dependency.
- Updated @redocly/openapi-core to v1.4.1.

## 1.4.0

### Minor Changes

- Added `recommended-strict` ruleset which uses the same rules as `recommended` but with the severity level set to `error` for all rules.
- Add JSON output support to the `split` and `join` commands.

### Patch Changes

- The `--host/-h` argument in the `preview-docs` command is now also used by the WebSocket server for hot reloading.
- Updated @redocly/openapi-core to v1.4.0.

## 1.3.0

### Minor Changes

- Added the possibility to configure the linting severity level of the configuration file for all CLI commands.
  Redocly CLI will exit with an error if there are any issues with the configuration file, and the severity is set to `error`.

### Patch Changes

- Updated @redocly/openapi-core to v1.3.0.

## 1.2.1

### Patch Changes

- Fixed an issue with nested refs in the `join` command.
- Fixed pattern for no-server-example.com rule to improve detection accuracy.
- Changed the report location for `pattern` and `notPattern` assertions to be more precise.
- Updated `unevaluatedItems` type definition to resolve either boolean or object schema per JSON Schema 2019-09 specification.
- Updated @redocly/openapi-core to v1.2.1.

## 1.2.0

### Minor Changes

- Added support for linting AsyncAPI v2 files, so that a wider range of API descriptions can use the Redocly linting workflow.

### Patch Changes

- Renamed API definition to API description for consistency.
- Updated @redocly/openapi-core to v1.2.0.

## 1.1.0

### Minor Changes

- Added `ignoreCase` option for `tags-alphabetical` rule.
- Added `join` support for OAS 3.1 definitions.
- Added support for Redoc v2.1.2, and aligned the dependencies for both projects.

### Patch Changes

- Fixed an issue where the `--remove-unused-components` option removed used components that were referenced as child objects.
- Updated Redocly config validation.
- Fixed the location pointer when reporting on the `no-path-trailing-slash` rule.
- Updated minimum required version of Node.js to v14.19.0, NPM to v7.0.0, and removed deprecated packages.
- Updated @redocly/openapi-core to v1.1.0.

## 1.0.2

### Patch Changes

- No code changes.
- Updated @redocly/openapi-core to v1.0.2.

## 1.0.1

### Patch Changes

- Fixed the build-docs command failing when running outside the root folder.
- Updated @redocly/openapi-core to v1.0.1.

# @redocly/openapi-core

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

- Fixed an issue where the TypeScript types of `@redocly/respect-core` relied on the `json-schema-to-ts` package without listing it as a dependency.
  The Arazzo types of `@redocly/respect-core` and `@redocly/openapi-core` follow the Arazzo Specification more closely, for example a `Replacement` requires its `target` and `value`.
- Fixed an issue where `bundle --dereferenced` repeated the `$id` and the `$anchor` of a schema in every copy of the schema.

  **Warning:** `bundle --dereferenced` no longer writes the `$id` and the `$anchor` of schemas.

- Fixed an issue where the `lint` command didn't check the references to an Arazzo source description without a `type`.
- Updated @redocly/config to v0.97.0.

## 2.99.0

### Patch Changes

- Fixed an issue where the `lint` command failed when the configuration had only `arazzo1_1Rules`.
  Corrected the error message about plugin rules to name the `arazzo1` key instead of `arazzo`.
- Fixed an issue where Respect and the `drift` command failed on a schema with an `$id`, an `$anchor`, or a `$dynamicAnchor` when several `$ref`s pointed to it.
- Updated @redocly/config to v0.94.0.
- Fixed the `CustomFunction` type of plugin assertion functions: the third argument is the context object with `baseLocation` and `rawValue`, not a location.
- Fixed an issue where the `lint` command reported an Arazzo source description without a `type`, and Respect didn't load it.
- Fixed an issue where `refTypes` in the result of `bundleDocument` had a type for the whole file when a `$ref` used only a part of the file.

## 2.98.0

### Patch Changes

- Updated @redocly/config to v0.92.0.

## 2.97.0

### Minor Changes

- Relative file paths in a config file included with `$ref` are now resolved from that file instead of from the root `redocly.yaml`.

  **Warning:** If a config file included with `$ref` is in another folder than the root `redocly.yaml`, rewrite its paths relative to that file.

## 2.96.0

### Minor Changes

- Added checks to the `spec-no-invalid-parameter-combinations` rule for header names that aren't valid HTTP field names and for `allowReserved` where it has no effect.

### Patch Changes

- Updated @redocly/config to v0.91.1.
- Fixed an issue where a GraphQL schema was read as YAML when its URL had a query, for example `schema.graphql?ref=main`.
- Fixed an issue where `bundle` kept the URI of a security scheme in a security requirement of an OpenAPI 3.2 description unchanged, so the URI did not point to the scheme in the bundled file, and `--remove-unused-components` removed the scheme.
  `bundle` replaces the URI with the name of the bundled security scheme.
- Fixed an issue where the `security-defined`, `security-scopes-defined`, and `no-unused-components` rules did not resolve a security requirement that names a security scheme by its URI in OpenAPI 3.2 descriptions.
  The `security-defined` rule reports a URI that does not resolve, `security-scopes-defined` checks the scopes of the scheme that the URI points to, and `no-unused-components` treats that scheme as used.

## 2.95.1

### Patch Changes

- Updated @redocly/config to v0.90.0.

## 2.95.0

### Minor Changes

- Updated Redocly CLI to treat `$ref` file paths as case-sensitive on every operating system, as Linux does.
  The same applies to the paths in `extends`, in `externalValue`, and in the `url` of an Arazzo source description.

  **Warning:** A path whose letter case differs from the name on disk no longer resolves on macOS and Windows, and the message displays the name to use.
  A configuration file named in another letter case, such as `Redocly.yaml`, is ignored with a warning.
  Check the letter case of these paths, and name the configuration file `redocly.yaml`.

## 2.94.1

## 2.94.0

### Patch Changes

- Fixed an issue where the `struct` rule did not check the `x-tagGroups` extension in OpenAPI 3.1 and 3.2 descriptions.

## 2.93.0

### Patch Changes

- Fixed an issue where `lint` and `bundle` followed the `$ref`s inside an `example` or `externalValue` file, and could send requests to an API without end.
- Fixed an issue where the rules that check examples and the `schema` assertion failed with `compare is not a function` on keywords such as `formatMinimum`.
  The rules and the assertion ignore these keywords, as Respect does.
- Fixed an issue where the rules that check examples and the `schema` assertion reported a `url` value on `localhost` or a private host as invalid.

## 2.92.0

### Patch Changes

- Updated @redocly/config to v0.88.0.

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

### Patch Changes

- Fixed an issue where the `spec-step-correlationId-receive` rule reported a `correlationId` in an Arazzo 1.0 step that the `struct` rule already reported.
- Fixed an issue where the `struct` rule did not report a step of an Arazzo 1.1 description that had an empty `dependsOn` list.
- Updated @redocly/config to v0.87.0.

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

### Patch Changes

- Fixed an issue where the `struct` rule did not report a `$self` field of an Arazzo 1.1 description that contained a fragment identifier.
- Fixed an issue where the `spec-sourceDescriptions-defined` rule did not report an `operationPath` or a `channelPath` of an Arazzo step that didn't reference a source description.
  For example, `channelPath: orderReady`.
- Fixed an issue where the `component-name-unique` rule reported schemas as not unique when a `$ref` in the root document pointed to them, such as schemas under `$defs` and `definitions`.
- Updated @redocly/config to v0.86.0.
- Fixed an issue where the `struct` rule did not report a `$self` field of an OpenAPI 3.2 description that contained a fragment identifier.

## 2.89.0

### Minor Changes

- Added the `spec-no-invalid-jsonpath-expressions` rule for Arazzo descriptions.
  It reports a JSONPath expression that does not follow the RFC 9535 syntax in the `condition` of a criterion, in the `selector` of a selector object, and in the `target` of a payload replacement.
- Added the `spec-reusableObject-reference-defined` rule for Arazzo descriptions.
  The rule reports a Reusable Object whose `reference` does not link to a parameter, a success action, or a failure action defined in `components`.
- Removed support for Node.js 20, which reached end-of-life on April 30, 2026.
  Update to Node.js 22.13.0 or higher.

### Patch Changes

- Fixed an issue where the `struct` rule did not report a step of an Arazzo 1.1 description that had a `channelPath` and no `action`.
- Fixed an issue where the `struct` and `spec-no-invalid-runtime-expressions` rules did not check a Selector Object used as the `payload` of a request body in Arazzo 1.1 descriptions.
- Fixed an issue where the `spec-step-operationId-resolved` rule did not report a step of an Arazzo description whose `operationId` was not defined in a source description with the `asyncapi` type.
  To check that, `lint` loads the AsyncAPI source descriptions of an Arazzo description.
- Updated @redocly/config to v0.84.0.

## 2.88.0

### Minor Changes

- Changed the severity of the `no-step-requestBody-with-workflowId` rule for Arazzo in the `recommended` ruleset from `warn` to `error`.
  The `lint` command fails on a step that uses `workflowId` together with `requestBody`, because the request body is not passed to the workflow.
  To keep the warning, set `no-step-requestBody-with-workflowId: warn` in the `rules` of your `redocly.yaml`.
- Changed the severity of the `outputs-defined` rule for Arazzo in the `recommended` ruleset from `warn` to `error`.
  The `lint` command fails on a runtime expression that references a step, a workflow, or an output that is not defined, such as `$steps.missing.outputs.id`.
  To keep the warning, set `outputs-defined: warn` in the `rules` of your `redocly.yaml`.

### Patch Changes

- Fixed an issue where the `no-illogical-composition-keywords` rule did not report a single-schema `allOf` that referenced a schema with a `discriminator` without declaring a subtype of it.
- Fixed an issue where the `bundle` command failed with `Maximum call stack size exceeded` on a circular `$ref`, for example, in a specification extension or an `example`.
- Fixed an issue where the `spec-step-operationId-resolved` rule did not report a step with a plain `operationId` in an Arazzo description that defined several non-`arazzo` source descriptions.
  Use the `$sourceDescriptions.<name>.<operationId>` form in such a description.
- Fixed an issue where the `outputs-defined` rule did not check the `context` of a criterion for references to a step, a workflow, or an output that is not defined.
- Fixed an issue where `lint` reported an output whose name contains a dot, such as `order.status`, as not defined, and `respect` failed to read its value.
- Fixed an issue where `lint` and `respect` reported a defined output as not defined when punctuation followed the reference, such as `$steps.create.outputs.id)` or `$steps.create.outputs.id==1`.

## 2.87.0

### Minor Changes

- Added the `spec-no-invalid-additionalOperations` rule, which reports an entry in the `additionalOperations` map of an OpenAPI 3.2 path item for a method that has its own field, such as `GET`.
- Added the `spec-no-invalid-parameter-combinations` rule for OpenAPI 3.x descriptions.
  The rule reports a path parameter without `required: true` or with `{` or `}` in its name, and a parameter or a header that uses `schema` together with `content`, or `example` together with `examples`.
- Added the `spec-no-invalid-xml-combinations` rule, which reports an XML Object of an OpenAPI 3.2 description that has the `nodeType` field together with the deprecated `attribute` or `wrapped` field.
- Added two checks to the `spec-querystring-parameters` rule: it reports a parameter with `in: querystring` that has no `content` field, or that has the `schema`, `style`, `explode`, or `allowReserved` field.

### Patch Changes

- Fixed an issue where the `struct` rule did not report an `arazzo` field that was not a version number of the Arazzo specification, such as `1.0.x`.
- Updated @redocly/config to v0.81.0.
- Fixed an issue where the `struct` rule did not report the `allowReserved` and `allowEmptyValue` fields in a Header Object of an OpenAPI 3.x description.
  The OpenAPI specification does not allow these fields in a Header Object.
- Fixed an issue where `lint` reported the boolean schemas `true` and `false` in OpenAPI 3.1 and 3.2 descriptions as invalid.
- Fixed an issue where `lint` reported the `cookie` value of a parameter's `style` field in OpenAPI 3.2 descriptions as invalid.
- Fixed an issue where the `struct` rule did not report an `openapi` field that was not a version number of the OpenAPI specification, such as `3.1.x`.
- Fixed an issue where the `remove-x-internal` decorator left security requirements that used a removed security scheme.
- Fixed an issue where the `security-defined` rule reported a security requirement that names a security scheme by its URI in OpenAPI 3.2 descriptions.
- Fixed an issue where the `spec-querystring-parameters` rule did not report a second `in: querystring` parameter of an operation when one of the two was a `$ref`.

## 2.86.0

### Patch Changes

- Fixed an issue where `lint` reported false `outputs-defined` errors and `respect` didn't run an Arazzo description when two workflows had steps with the same `stepId`.
  Two workflows can use the same `stepId` without false errors, and the rule reports a reference to a step of another workflow.
- Updated @redocly/config to v0.79.2.

## 2.85.0

### Minor Changes

- Added the `no-step-requestBody-with-workflowId` rule for Arazzo descriptions.
  It reports the `requestBody` of a step that uses `workflowId`, because a request body is only passed to an operation.
- Added the `spec-no-invalid-runtime-expressions` rule for Arazzo descriptions.
  It reports an invalid runtime expression in the `outputs` of a workflow or a step, in the `context` of a criterion or a selector, in the `reference` of a reusable object, and in the `operationPath` or the `channelPath` of a step.
- Added the `spec-step-dependsOn-defined` rule for Arazzo 1.1.0 descriptions.
  The rule reports a step whose `dependsOn` list has a value that does not reference a defined step.

### Patch Changes

- Fixed an issue where the `struct` rule did not validate a Selector Object used as the `value` of a parameter in an Arazzo 1.1 description.
- Updated @redocly/config to v0.79.1.
- Fixed an issue where Respect failed with the `Maximum call stack size exceeded` error when more than one Arazzo file in a run used the same OpenAPI description with a recursive schema.

## 2.84.0

### Minor Changes

- Added support for the OAuth2 `clientCredentials` and `password` flows to the `x-security` extension in Respect.

### Patch Changes

- Fixed an issue where the `struct` rule didn't report an Arazzo criterion that has a `type` and no `context`.
- Fixed an issue where the `struct` rule reported an Arazzo request body that had no `payload`, even though the field was optional.
- Updated @redocly/config to v0.79.0.

## 2.83.0

### Minor Changes

- Added the `spec-step-parameters-in-required` rule for Arazzo descriptions.
  It reports a step or workflow parameter without the `in` field, unless it only reaches steps that use `workflowId`.

### Patch Changes

- Updated @redocly/config to v0.76.0.
- Updated @redocly/config to v0.77.0.

## 2.82.0

### Minor Changes

- Added the `spec-action-workflowId-defined` rule for Arazzo descriptions.
  It reports a success or failure action whose `workflowId` does not reference an existing workflow.

### Patch Changes

- Fixed an issue where the `spec-sourceDescriptions-defined` rule reported the `workflowId` of a success or a failure action with the `end` type.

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
- Changed the built-in rulesets to enable `spec-example-values` instead of the deprecated `no-example-value-and-externalValue` rule.
  The configuration linter warns about the deprecated rule.

### Patch Changes

- Fixed an issue where an example with `externalValue` and a `value` of `0`, `false`, `null`, or an empty string was not reported.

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
- Fixed an issue where the `no-invalid-schema-examples`, `no-invalid-media-type-examples`, and `no-invalid-parameter-examples` rules reported a valid decimal example.

  The rules accept a value that differs from a multiple by less than one millionth of `multipleOf`, such as `1.0000001` for `multipleOf: 1`.

- Updated @redocly/config to v0.75.0.

## 2.79.0

## 2.78.0

### Minor Changes

- Added the `spec-querystring-parameters` rule for Arazzo 1.1.0 descriptions.
  The rule reports a step that has more than one `querystring` parameter or mixes `querystring` with `query` parameters, counting the parameters of its workflow.

### Patch Changes

- Updated @redocly/config to v0.74.0.

## 2.77.0

### Patch Changes

- Updated @redocly/config to v0.72.1.

## 2.76.0

## 2.75.0

### Minor Changes

- Added support for the `platform` option and the `access.rbac.platform` scope in `redocly.yaml`.
- Added a warning for deprecated options in `redocly.yaml`, for example `reunite`, which `platform` replaces.

## 2.74.0

### Minor Changes

- Removed the `color` option of `formatProblems`, which switched colors on or off for the whole process.
  The output follows the terminal detection, so set `FORCE_COLOR` or `NO_COLOR` to override it.

### Patch Changes

- Fixed an issue where `lint` reported Media Type Objects under `components.mediaTypes` in OpenAPI 3.2 descriptions as invalid.
  A `$ref` to such an object goes in a `content` entry, as the specification defines.
- Fixed an issue where `lint` reported the `encoding`, `prefixEncoding`, and `itemEncoding` fields of a nested Encoding Object in OpenAPI 3.2 descriptions as invalid.
  The `spec-no-invalid-encoding-combinations` rule also checks nested Encoding Objects.
- Fixed the messages of configurable rules and the codeframes in the `json` output so that they no longer carry terminal color codes.
- Fixed the `spec-strict-refs` rule so that it no longer reports a `$ref` to a Media Type Object in a `content` entry of OpenAPI 3.2 descriptions.

## 2.73.0

### Minor Changes

- Added the `no-server-variables-empty-enum` rule to the `spec` ruleset for OpenAPI 3.1 and 3.2 descriptions, where the specification requires a non-empty `enum` that holds the `default` value.

## 2.72.1

### Patch Changes

- Fixed an issue where bundling `@redocly/openapi-core` for the browser failed with `"fileURLToPath" is not exported` and `"pathToFileURL" is not exported` errors.

## 2.72.0

### Minor Changes

- Added an experimental `diff` command that compares two API descriptions, reports changes, and rates every change by the semver bump it requires (`patch`, `minor`, or `major`).
  `--fail-on` sets the impact that fails the run and `--check-version` verifies that `info.version` was bumped accordingly.

### Patch Changes

- Updated @redocly/config to v0.69.0.

## 2.71.2

### Patch Changes

- Fixed an issue where the `no-unresolved-refs` rule reported discriminator mapping values that are schema names (for example, `dog: Dog`) as unresolved references.
  The rule still reports schema names that do not match a schema in `components.schemas`.
- Fixed an issue where the `bundle` command didn't resolve a `$ref` in an overlay that pointed to a local file when the API description was a URL.
  The command tried to download the file from the server that hosts the API description instead of reading it from disk.

## 2.71.1

## 2.71.0

## 2.70.0

## 2.69.0

## 2.68.0

### Patch Changes

- Fixed an issue where the `struct` rule didn't report Arazzo 1.1.0 success and failure actions that had `parameters` without a `workflowId`, or action parameters with an `in` field.
  Action parameters are passed as inputs to the target workflow, so they require a `workflowId` and can't have an `in` field.
  Existing Arazzo descriptions with these actions fail `lint`, and `respect` doesn't run them.

## 2.67.1

## 2.67.0

### Minor Changes

- Added an `excludedMethods` option to the `operation-4xx-response` rule, which skips operations that use the listed HTTP methods.

## 2.66.1

## 2.66.0

### Patch Changes

- Updated @redocly/config to v0.67.0.

## 2.65.1

### Patch Changes

- Fixed the `no-schema-type-mismatch` rule to report `properties` on any non-`object` type and `items` on any non-`array` type, such as `type: string` with `properties`.
  Previously, the rule only reported `properties` on `array` and `items` on `object`.

  **Note:** Because the rule is an error in the `recommended` ruleset, descriptions that passed before may now fail.

- Fixed an issue where the `struct` rule incorrectly reported an error for `type: file` in response schemas of OpenAPI 2.0 API descriptions.

## 2.65.0

## 2.64.1

### Patch Changes

- Fixed an issue where `lint` and `bundle` crashed with `Unknown type name found: string` on OpenAPI 3.2 descriptions that had a `deviceAuthorization` OAuth flow with non-empty `scopes`.

## 2.64.0

### Minor Changes

- Added the `onSettled` middleware hook to the generated TypeScript client.
  Added the `client.telemetry` option to the `generate-client` command.

### Patch Changes

- Updated `@redocly/config` to v0.66.0.

## 2.63.0

## 2.62.2

## 2.62.1

## 2.62.0

## 2.61.0

### Patch Changes

- Updated `@redocly/config` to `v0.65.0`.

## 2.60.0

## 2.59.0

### Patch Changes

- Updated `@redocly/config` to `v0.62.0`.

## 2.58.2

## 2.58.1

### Patch Changes

- Updated `@redocly/config` to `v0.61.1`.
- Improved performance of the `no-invalid-media-type-examples`, `no-invalid-schema-examples`, and `no-invalid-parameter-examples` rules by reusing validators for schemas that are referenced or repeated.

## 2.58.0

### Minor Changes

- Added the `redocly recheck` command.
  It lints Markdown prose and structure from the `recheck` block in `redocly.yaml`, with presets named in the root `extends` (for example `recheck/markdown`).
  Presets merge with the `recheck` blocks in `extends` order, like other presets.
  The engine's actions return data.
  The CLI prints it.
  Two agent skills ship in the package under `skills/` and with the repository's other skills: `recheck-lint` runs the command on touched Markdown, and `recheck-config` tunes the `recheck` block.
- Added the `plugins` option to `loadConfig` and `createConfig`: ready plugin objects that are added next to the built-in plugin.
  Resolved configs carry the merged `recheck` block in `Config.recheck`.
  A `recheck/*` entry in `extends` resolves like any other preset when a plugin with the id `recheck` is passed, and is skipped otherwise.
  `lint` reads no rules from the block.
  A custom plugin cannot use the id `recheck`.

### Patch Changes

- Improved the consistency of how configuration file problems are reported.
  Commands with machine-readable output formats, such as `json`, `junit`, `checkstyle`, and `sarif` also report configuration file problems instead of hiding them.
  A configuration file that fails to load displays a specific error message instead of a generic one.

  **Note**: Configuration file problems are printed to `stderr` in the `codeframe` format for every command, regardless of the `--format` option.

## 2.57.0

### Minor Changes

- Added `const` checking to the `no-enum-type-mismatch` rule: a `const` value must conform to the schema's `type`, the same way every `enum` value does.

  **Note**: linting output may include new errors for schemas whose `const` value doesn't match their `type`.

### Patch Changes

- Fixed an issue where `no-enum-type-mismatch` dropped violations and reported a wrong location when `type` was written as an array.

## 2.56.1

### Patch Changes

- Improved overall startup performance.

## 2.56.0

### Minor Changes

- Added support for applying Overlay documents to the `bundle` command output.
  Pass overlays with the new `--overlay` option or list them under `overlays` for an API in `redocly.yaml`.
- Added support for linting Overlay 1.1 and 1.2 documents, including the `copy` action field, the `$self` field, and reusable actions in `components.actions`.
  The `spec-ref-siblings` rule now checks the fields next to a reusable action `$ref` in Overlay documents.

### Patch Changes

- Updated @redocly/config to v0.59.0.

## 2.55.0

### Patch Changes

- Updated @redocly/config to v0.58.0.
- Fixed an issue where the `workflow-dependsOn` rule reported a duplicate when different workflows listed the same workflow in `dependsOn`.

## 2.54.3

## 2.54.2

### Patch Changes

- Updated @redocly/config to v0.57.0.

## 2.54.1

## 2.54.0

## 2.53.3

## 2.53.2

### Patch Changes

- Added `start` and `end` line and column positions to each problem location in the `--format=json` lint output.

## 2.53.1

## 2.53.0

### Minor Changes

- Added a `disallowDefault` option to the `operation-2xx-response` rule, which requires an explicit 2xx response when enabled.
  There is no change in current behavior.

## 2.52.1

## 2.52.0

### Minor Changes

- Added a `strategy` option to the `component-name-unique` rule, matching the `--component-names-strategy` option of the `bundle` command.

### Patch Changes

- Updated @redocly/config to v0.56.0.

## 2.51.2

### Patch Changes

- Fixed an issue where Redocly config resolution failed when plugins used ESM syntax.

## 2.51.1

## 2.51.0

### Patch Changes

- Fixed an issue where `respect` and the `x-security-scheme-required-values` rule incorrectly rejected `x-security` HTTP schemes written with non-lowercase casing (such as `Basic`, `Bearer`, or `Digest`).
  RFC 7235 scheme names are case-insensitive.

## 2.50.0

### Minor Changes

- Added a new `schema` assertion for configurable rules.
  The assertion validates a property value against a JSON Schema.

## 2.49.1

### Patch Changes

- Updated @redocly/config to v0.55.0.
- Fixed an issue where rule incorrectly reported a duplicate parameter when two or more `$ref`s pointed to the same path item.
- Updated @redocly/config to v0.54.0.

## 2.49.0

### Minor Changes

- Added the `no-illogical-composition-keywords` rule.

  **Note**: the rule is set to `warn` in the `recommended` ruleset and to `error` in `recommended-strict`. Existing API descriptions may report new problems.

## 2.48.0

### Patch Changes

- Fixed an issue where the `bundle` command didn't resolve `$ref`s inside an AsyncAPI 3 Multi Format Schema Object.

## 2.47.0

### Minor Changes

- Added a Vendor Extensions metric to the `stats` command that reports how many distinct `x-` extensions a description file uses and how often each one occurs.

### Patch Changes

- Fixed the `stats` command reporting wrong parameter count for AsyncAPI descriptions.

## 2.46.2

### Patch Changes

- Improved the error message raised when a configurable rule is missing the `assertions` block.
- Fixed an issue where the `no-duplicated-enum-values` rule didn't report duplicated enum values that are objects or arrays.

  Fixed an issue where the `no-duplicated-enum-values` rule printed `[object Object]` when reporting duplicate values.

## 2.46.1

### Patch Changes

- Updated `@redocly/ajv` to `^8.18.3`.

## 2.46.0

### Minor Changes

- Added the `spec-ref-siblings` rule that reports properties placed next to a `$ref` which the specification does not allow.

### Patch Changes

- Fixed the `struct` rule to report unexpected fields on AsyncAPI 3 messages and message traits.
- Fixed an issue where remote `$ref`s with query parameters in the URL were not resolved.

## 2.45.0

### Minor Changes

- Fixed the `bundle` command losing schema keywords (such as `title`, `properties`, or `required`) written next to a `$ref` when the referenced schemas started with their own `$ref`.

## 2.44.2

### Patch Changes

- Changed the severity of the `security-defined` rule for AsyncAPI 2.x and 3.x in the `recommended` ruleset from `error` to `warn`.
  AsyncAPI descriptions with undefined or unresolved security no longer fail linting by default.

## 2.44.1

### Patch Changes

- Fixed an issue where the `operation-4xx-problem-details-rfc7807` rule incorrectly reported the `type` and `title` properties inherited through `allOf` as missing.

## 2.44.0

### Minor Changes

- Added the `no-duplicated-enum-values` rule that requires all values in an `enum` to be unique.
  The rule is enabled at the `warn` level in the `recommended` ruleset.

  **Note**: linting output may include new warnings for API descriptions that contain duplicated enum values.

- Added the `no-unsafe-markdown` rule that disallows potentially executable content in `description` fields.
  The rule is enabled at the `warn` level in the `recommended` ruleset.

  **Note**: linting output may include new warnings for `description` fields that contain potentially executable content.

- Added `security-defined` rule for AsyncAPI 2.x and 3.x.

  **Warning**: this rule is enabled at `error` severity in the `recommended` ruleset, so AsyncAPI documents that previously linted clean may now fail. The rule flags security `$ref`s that target an undefined scheme or a path outside `components.securitySchemes`, and operations that declare no `security` of their own when the applicable servers don't supply one either.

## 2.43.3

## 2.43.2

### Patch Changes

- Updated @redocly/config to v0.53.1.

## 2.43.1

### Patch Changes

- Fixed `skipPluginEval` to keep `extends` unresolved instead of failing when the config extends a plugin preset.

## 2.43.0

### Minor Changes

- Added a `skipPluginEval` option to `loadConfig` that resolves plugin paths without importing or executing plugin code — the returned plugins contain only their `absolutePath`.

## 2.42.0

### Minor Changes

- Added an experimental `generate-client` command that generates a typed, zero-dependency TypeScript client from an OpenAPI description — auth, retries, middleware, typed SSE streaming, pagination, and multipart included — plus optional companion generators for Zod validation, TanStack Query and SWR hooks, MSW mocks, and date transformers.
  See the [`generate-client` command reference](https://redocly.com/docs/cli/commands/generate-client) and the [Use the generated client](https://redocly.com/docs/cli/guides/use-generated-client) guide.

### Patch Changes

- Updated @redocly/config to v0.53.0.

## 2.41.2

### Patch Changes

- Updated js-yaml from `5.2.1` to `5.2.2` to resolve a vulnerability in YAML parsing.

## 2.41.1

## 2.41.0

### Minor Changes

- Added a new built-in rule `security-scopes-defined` that requires every scope used in a security requirement to be defined in the corresponding OAuth2 security scheme.
  The rule supports OpenAPI 2.0/3.x and AsyncAPI 2.6/3.0, suggests the closest defined scope for typos, and has an opt-in `requireScopes` option that requires OAuth2 security requirements to list at least one scope.

## 2.40.0

### Minor Changes

- Added linting for the OpenAPI 3.2 Example Object `dataValue` field.

### Patch Changes

- Updated @redocly/config to v0.52.0.
- Updated js-yaml from `4.2.0` to `5.2.1`.
  Fixed an issue where strings that look like numbers with underscores (for example `'12_34'`) had quotation marks removed by the `bundle` command.
  These strings stay quoted in the output.

  **Note**: YAML parsing is stricter: a multi-line flow collection whose closing bracket is not indented deeper than its parent key is now a parse error.
  Parse errors are reported at the offending token instead of the end of the document.

- Fixed an issue where the `bundle` command rewrote internal `$ref`s pointing to other `$ref`s.
  The issue caused AsyncAPI 3 operation `messages` references to point to `components` instead of channel messages.

## 2.39.0

### Minor Changes

- Added support for AsyncAPI 3.1.0 descriptions.
- Fixed the `struct` rule to validate the contents of AsyncAPI protocol-specific bindings.
  Added typed definitions for the `sns`, `sqs`, `ibmmq`, `googlepubsub`, `pulsar` and `ros2` bindings.

### Patch Changes

- Updated @redocly/config to v0.51.0.

## 2.38.0

### Patch Changes

- Updated @redocly/config to v0.50.1.

## 2.37.0

### Minor Changes

- Added experimental support for linting GraphQL SDL schema files (`.graphql` / `.gql`).

### Patch Changes

- Updated @redocly/config to v0.50.0.

## 2.36.0

### Patch Changes

- Updated @redocly/config to v0.49.1.

## 2.35.1

## 2.35.0

### Minor Changes

- Added support for validating Arazzo 1.1.0 descriptions syntax in the `lint` command.
- Added the `spec-step-mutually-exclusive-fields` Arazzo rule to flag steps that use more than one mutually exclusive operation field (`operationId`, `operationPath`, `workflowId`, `channelPath`, or `x-operation`).

## 2.34.0

## 2.33.2

## 2.33.1

### Patch Changes

- Improved AsyncAPI 3 types.
- Updated js-yaml from `4.1.1` to `4.2.0`.

## 2.33.0

### Minor Changes

- Added the `--component-names-strategy` option to the `bundle` command.
  This option allows a choice of how inline Schema components are named: `basename` (default) or `title` (from each schema's `title` field).

## 2.32.2

## 2.32.1

### Patch Changes

- Fixed spurious "can't resolve reference" warnings when linting multiple APIs concurrently.

## 2.32.0

### Minor Changes

- Added support for `junit` output in the `lint` command.

## 2.31.6

## 2.31.5

### Patch Changes

- Updated the `no-unused-components` rule to validate unused security schemes.
- Fixed the `remove-unused-components` decorator to remove unused security schemes.

  **Warning:** The bundler may now remove more unused components than before.

## 2.31.4

### Patch Changes

- Updated @redocly/config to v0.49.0.

## 2.31.3

## 2.31.2

### Patch Changes

- Fixed the `remove-unused-components` decorator to remove unused components containing `allOf` keyword.

  **Warning:** The bundler may now remove more unused components than before.

- Fixed the `no-unused-components` rule to highlight unused schemas containing `allOf` keyword.

## 2.31.1

### Patch Changes

- Updated `@redocly/config` to `v0.48.2`.

## 2.31.0

### Minor Changes

- Added support for clearing the plugins cache.

## 2.30.6

## 2.30.5

### Patch Changes

- Fixed an issue where using environment variables in `redocly.yaml` caused a config validation error during the build.

## 2.30.4

### Patch Changes

- Added `contains` assertion to check that all listed strings are present in an array property.

## 2.30.3

### Patch Changes

- Updated `@redocly/ajv` to `v8.18.1`

## 2.30.2

### Patch Changes

- Improved Redocly config validation: now the config checks for typos in built-in decorator names.

## 2.30.1

## 2.30.0

### Minor Changes

- Added a `reference` property to `context.report()` so that custom rules can link to external documentation.
  When set, the URL is rendered beneath the message in both stylish and `github-actions` output formats.
  Configurable rules also accept a top-level `reference` field.

## 2.29.2

### Patch Changes

- Updated `@redocly/config` to `v0.48.1`.

## 2.29.1

### Patch Changes

- Fixed an issue where discriminator's `mapping` values written as bare local file names were not resolved during build.

## 2.29.0

## 2.28.1

## 2.28.0

### Minor Changes

- Moved the `remove-unused-components` decorator to the post-bundle phase so that components that become unused only after `$ref` resolution are correctly removed.

### Patch Changes

- Fixed an issue where the discriminator's `defaultMapping` property was not resolved when bundling.

## 2.27.1

### Patch Changes

- Fixed an issue where `--component-renaming-conflicts-severity` ignored conflicts when different files had components with the same name but different content.

  **Warning:** Autogenrated component names and `$ref` paths in bundled documents may differ from older releases.

## 2.27.0

### Patch Changes

- Updated @redocly/config to v0.48.0.

## 2.26.0

### Minor Changes

- Added `excludedPaths` option to the `no-http-verbs-in-paths` rule, allowing specific paths to be excluded from evaluation.

### Patch Changes

- Fixed the `no-required-schema-properties-undefined` rule to report when a required property is not defined in every `oneOf`/`anyOf` branch.
- Updated @redocly/config to v0.46.1.

## 2.25.4

### Patch Changes

- Updated `@redocly/config` to `v0.46.0`.

## 2.25.3

### Patch Changes

- Fixed multiple issues in the `spec-discriminator-defaultMapping` rule that could cause crashes or incorrect validation results.
  The rule now correctly resolves existing schema names, traverses composite schemas (`allOf`, `anyOf`, `oneOf`) to find required properties, treats `defaultMapping` values as `$ref`s to schemas, resolves `$ref`s correctly across files, and handles cyclic schema dependencies.

## 2.25.2

### Patch Changes

- Updated `@redocly/config` to `v0.45.0`.
- Fixed a crash when a non-string value (for example, a number) was used in an `extends` array in `redocly.yaml` inside `scorecard`/`scorecardClassic`.
  Fixed a crash when reference could not be resolved in `extends`.
- Improved error message when a plugin is not detected.
- Updated `picomatch` dependency to `^4.0.4`.

## 2.25.1

## 2.25.0

### Minor Changes

- Added `no-mixed-number-range-constraints` rule for OpenAPI `3.1+`, as well as for AsyncAPI and Arazzo.
  This rule warns when schemas use both `maximum` and `exclusiveMaximum` or both `minimum` and `exclusiveMinimum` keywords.

### Patch Changes

- Updated @redocly/config to v0.44.2.
- Fixed an issue where invalid discriminator mapping values could cause linting to fail.

## 2.24.1

## 2.24.0

### Minor Changes

- Added `x-allowReserved` extension for Respect.
  This extension enables the use of unencoded reserved characters in query parameter values in Arazzo workflows.

## 2.23.0

### Patch Changes

- Added export of `regexFromString` function.

## 2.22.1

## 2.22.0

### Patch Changes

- Extended the `nonEmpty` assertion to support arrays.
  An empty array is now treated as empty during linting.

## 2.21.1

## 2.21.0

### Minor Changes

- Added a new option to the `filter-in` decorator, allowing to filter through specific target nodes (`PathItem` or `Operation`).
- Added a new option to the `filter-out` decorator, allowing to filter through specific target nodes (`PathItem` or `Operation`).

## 2.20.5

### Patch Changes

- Updated @redocly/config to v0.44.1.

## 2.20.4

### Patch Changes

- Improved error messaging when a path parameter referenced via `$ref` is not used in the path.

## 2.20.3

## 2.20.2

### Patch Changes

- Add support for data: URLs (RFC 2397) in references.
  The resolver now handles inline base64-encoded and URL-encoded data in $ref fields, allowing schemas and other content to be embedded directly as data URLs.
- Updated `@redocly/config` to v0.44.0.

## 2.20.1

### Patch Changes

- Updated `@redocly/ajv` to `v8.18.0`

## 2.20.0

### Minor Changes

- Added AsyncAPI support to the `stats` command.

## 2.19.2

### Patch Changes

- Fixed an issue where `scorecardClassic` configurations were not resolved.

## 2.19.1

## 2.19.0

### Minor Changes

- Added the `spec-querystring-parameters` rule (OpenAPI 3.2).
  This rule enforces that `query` and `querystring` are not mixed in the same operation/path parameter set, and that at most one `querystring` parameter is declared per operation or path.

## 2.18.2

### Patch Changes

- Fixed false positive errors in example validation for OpenAPI 3.0.x and OpenAPI 2.x.

## 2.18.1

### Patch Changes

- Updated `@redocly/ajv` to v8.17.4.
- Fixed validation of examples where combining `required` with `readOnly` or `writeOnly` properties would incorrectly generate warnings.

## 2.18.0

### Minor Changes

- Added `lintEntityWithScorecardLevel` function to validate entity files against scorecard level configurations and `lintSchema` function to lint individual schemas from API description files.

### Patch Changes

- Updated @redocly/config to v0.43.0.

## 2.17.0

### Minor Changes

- Added support for Media Types in the Components model.
- Added new `outputs-defined` Arazzo rule, ensuring outputs are defined before use.

## 2.16.0

### Minor Changes

- Added a new `--component-renaming-conflicts-severity` option for the `bundle` command to control how naming conflicts are reported when bundling API descriptions with external references.

### Patch Changes

- Redirected bundling problems (such as lint errors and warnings) to `stderr` instead of `stdout` to avoid interfering with the bundled output.

## 2.15.2

### Patch Changes

- Fixed an issue where improperly structured OpenAPI examples caused the linter to fail.

## 2.15.1

### Patch Changes

- Updated @redocly/config to v0.41.4.
- Added `description` and `documentationLink` properties to NodeTypes.
  Renamed Redocly configuration types to better reflect their purpose and relations.
- Updated @redocly/config to v0.41.3.

## 2.15.0

### Patch Changes

- Fixed an issue where `.redocly.lint-ignore.yaml` was not loaded in browser environments.

## 2.14.9

### Patch Changes

- Revert: fixed an issue where `.redocly.lint-ignore.yaml` was not loaded in browser environments.

## 2.14.8

### Patch Changes

- Allowed `x-query` operations names in OpenAPI 3.0 and 3.1 similar to `query` in OpenAPI 3.2.
- Fixed an issue where multi-line lint error messages could break Markdown formatting.

## 2.14.7

### Patch Changes

- Fixed an issue where the `no-invalid-media-type-examples`, `no-invalid-parameter-examples`, and `no-invalid-schema-examples` would not trigger warnings when an example defined in a schema.

## 2.14.6

### Patch Changes

- Fixed an issue where `.redocly.lint-ignore.yaml` was not loaded in browser environments.

## 2.14.5

### Patch Changes

- Updated @redocly/config to v0.41.2.
- Added an `ajv` npm alias dependency to satisfy peer dependency requirements and prevent installation warnings.

## 2.14.4

## 2.14.3

## 2.14.2

### Patch Changes

- Improved overall performance by skipping unnecessary JSON pointer escaping and unescaping.

## 2.14.1

### Patch Changes

- Fixed an issue where JSON Pointers containing special characters (like `%`) were not properly URI-encoded.
  When these pointers were used as URI identifiers, they caused validation errors with properties containing percent signs or other special characters.

## 2.14.0

### Patch Changes

- Updated @redocly/config to v0.41.1.

## 2.13.0

### Minor Changes

- Implemented basic support for OpenRPC specification.

## 2.12.7

## 2.12.6

### Patch Changes

- Fixed `path-params-defined` rule to correctly skip parameters defined through `$ref`.

## 2.12.5

### Patch Changes

- Updated @redocly/config to v0.41.0.

## 2.12.4

### Patch Changes

- Fixed false positive reports for path parameters in callback operations reported by the `path-parameters-defined` rule.

## 2.12.3

## 2.12.2

## 2.12.1

### Patch Changes

- Updated `@redocly/ajv` to `v8.17.1` and `ajv-formats` to `v3.0.1`.

## 2.12.0

### Minor Changes

- Added OpenAPI 3.2 XML modeling support.

### Patch Changes

- Fixed an issue where the `no-required-schema-properties-undefined` caused a crash when encountering unresolved `$ref`s.
- Updated @redocly/config to v0.40.0.

## 2.11.1

### Patch Changes

- Updated @redocly/config to v0.38.0.
- Fixed an issue where the content of `$ref`s inside example values was erroneously resolved during bundling and linting.
- Fixed `no-invalid-media-type-examples` for schemas using `anyOf`/`oneOf`.

## 2.11.0

### Minor Changes

- Added `REDOCLY_CLI_LINT_MAX_SUGGESTIONS` environment variable to limit displayed suggestions (default: 5).

### Patch Changes

- Updated @redocly/config to v0.37.0.

## 2.10.0

### Minor Changes

- Added support for message placeholders in custom rule error messages.

## 2.9.0

### Minor Changes

- Added support for `schemeName` in `x-security` at the workflow level (Arazzo). Added new lint rules: `arazzo/no-x-security-both-scheme-and-scheme-name` and `arazzo/x-security-scheme-name-link`. Updated core configs to include new rules.

### Patch Changes

- Updated @redocly/config to v0.36.2.

## 2.8.0

### Minor Changes

- Added the `no-invalid-schema-examples` and `no-invalid-parameter-examples` to the `recommended` ruleset.
  Added the `no-duplicated-tag-names` to the `spec` ruleset.

## 2.7.1

### Patch Changes

- Fixed an issue where `no-required-schema-properties-undefined` rule did not evaluate properties in `any` and `oneOf`.
- Fixed an issue where references were not resolved when used inside other properties alongside the `$ref` keyword.

## 2.7.0

### Minor Changes

- Added new `bundleOas` export: a lightweight function for bundling OpenAPI specifications.

## 2.6.0

### Minor Changes

- Added new rules for validating OpenAPI 3.2 description files: `spec-no-invalid-tag-parents`, `spec-example-values`, `spec-discriminator-defaultMapping`, and `spec-no-invalid-encoding-combinations`.
  Deprecated the `no-example-value-and-externalValue` rule in favor of `spec-example-values`.

### Patch Changes

- Fixed an issue where the `bundle` command did not substitute self-references with local references.

## 2.5.1

### Patch Changes

- Fixed an issue where the `no-http-verbs-in-paths` rule was incorrectly flagging path names containing the verb `query`.

## 2.5.0

## 2.4.0

## 2.3.1

### Patch Changes

- Arazzo decorators and preprocessors now merge both root and Arazzo-specific config, ensuring all relevant settings are applied.

## 2.3.0

### Minor Changes

- Added basic support for **OpenAPI 3.2** specification.

## 2.2.3

### Patch Changes

- Fixed an issue where the Respect workflow separator did not render correctly in GitHub CI environments.

## 2.2.2

### Patch Changes

- Resolved an issue with CLI dependencies to ensure proper package resolution.

## 2.2.1

### Patch Changes

- Fixed an issue where the `remove-unused-components` decorator was not functioning when configured at the API level.

## 2.2.0

## 2.1.5

## 2.1.4

### Patch Changes

- Fixed undefined variable used in the `remove-unused-components` decorator, which prevented an invalid reference error from being reported.

## 2.1.3

### Patch Changes

- Updated @redocly/config to v0.31.0.

## 2.1.2

### Patch Changes

- Updated @redocly/config to v0.30.0.

## 2.1.1

### Patch Changes

- Added support for lint plugins in the browser environment.

## 2.1.0

### Patch Changes

- Fixed an issue where wildcard file patterns were not recognized in the Docker image.
- Exposed additional type definitions, making it easier for custom plugin authors to write and maintain custom rules and visitors.

## 2.0.8

### Patch Changes

- Updated @redocly/config to v0.29.0.

## 2.0.7

## 2.0.6

### Patch Changes

- Fixed an issue where files specified in decorators parameters were not always resolved correctly.
  The resolution logic now properly locates the specified files relative to the config file for `info-description-override`, `media-type-examples-override`, `operation-description-override`, and `tag-description-override` decorators.

## 2.0.5

### Patch Changes

- Fixed an issue where the root config was not properly merged with the `apis` config.
- Resolved an issue that caused configuration parsing to fail when the config value was set to `null`.

## 2.0.4

### Patch Changes

- Updated @redocly/config to v0.28.0.

## 2.0.3

### Patch Changes

- Fixed `$ref`s resolution for metadata-schema in `redocly.yaml`.
- Fixed binary response data in `Respect` results by properly encoding it as base64.

## 2.0.2

## 2.0.1

### Patch Changes

- Fixed an issue where the `no-required-schema-properties-undefined` rule incorrectly resolved nested `$ref`s relative to the file in which they were defined.

## 2.0.0

### Major Changes

- Removed backward compatibility for the `spec` rule. Use `struct` instead.
- Removed support for the deprecated `apiDefinitions` option in the Redocly config. Use `apis` instead.
  Removed the `labels` field within the `apis` section, which was associated with the legacy Redocly API Registry product.
- Replaced the `SpecVersion`, `SpecMajorVersion`, `OPENAPI3_METHOD`, and `OPENAPI3_COMPONENT` enums with types for improved flexibility and type safety.
  Removed the unused `OasVersion` enum.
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
- Added support for `extends` bundling and array-based plugin configuration.
  Fixed the extends order in the configuration.
- Removed support for the deprecated `assert/` prefix in configurable rules. Use `rule/` prefix instead.
- Migrated the codebase to ES Modules from CommonJS, bringing improved code organization and better support for modern JavaScript features.
  Update to Node.js version 20.19.0+, 22.12.0+, or 23+.
- Streamlined Redocly configuration interfaces for improved developer experience.
  Removed `StyleguideConfig` class in favor of the unified `Config` class.
  Removed `getMergedConfig` function - use `Config.forAlias()` method instead to retrieve API-specific configurations.

### Minor Changes

- Added `x-security` extension for Respect that enables secure handling of authentication in Arazzo workflows.
  Use this extension to:

  - Define security schemes at the step level using either predefined schemes or inline definitions
  - Pass values of secrets (passwords, tokens, API keys)
  - Support multiple authentication types including API Key (query, header, or cookie), Basic Authentication, Bearer Token, Digest Authentication, OAuth2, and OpenID Connect
  - Automatically transform security parameters into appropriate HTTP headers or query parameters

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

### Patch Changes

- Improved performance of configuration parsing.
- Updated @redocly/config to v0.26.4.
- Updated @redocly/config to v0.24.3.
- Fixed an issue where the `ignoreLastPathSegment` option of the `path-segment-plural` rule had no effect if the path contained only one segment, resulting in an error.
- Fixed plugins validation in config files referenced in the `extends` section.
- Refactored `@redocly/respect-core` to eliminate Node.js-specific dependencies, improving cross-platform compatibility.
- Updated @redocly/config to v0.24.1.
- Fixed an issue where the config resolver grouped assertions instead of returning unchanged rules.
- Fixed Redocly CLI to correctly read `residency` from the Redocly configuration file.
- Fixed incorrect validation logic for the `constructor` property.

## 2.0.0-next.10

### Major Changes

- Removed support for the deprecated `theme` property of Redocly config.
  All the properties of `theme` are now available in the config root.

## 2.0.0-next.9

### Major Changes

- Replaced the `SpecVersion`, `SpecMajorVersion`, `OPENAPI3_METHOD`, and `OPENAPI3_COMPONENT` enums with types for improved flexibility and type safety.
  Removed the unused `OasVersion` enum.

### Patch Changes

- Refactored `@redocly/respect-core` to eliminate Node.js-specific dependencies, improving cross-platform compatibility.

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
- Fixed an issue where the config resolver grouped assertions instead of returning unchanged rules.

## 2.0.0-next.7

### Patch Changes

- Updated @redocly/config to v0.26.4.

## 2.0.0-next.6

### Patch Changes

- Improved performance of configuration parsing.

## 2.0.0-next.5

### Major Changes

- Removed the deprecated `path-excludes-patterns` and `info-license-url` rules.

## 2.0.0-next.4

### Minor Changes

- Added validation for JSON Schema format.

## 2.0.0-next.3

### Minor Changes

- Configured the `spec` ruleset for OpenAPI, AsyncAPI, Arazzo, and Overlay specifications.
  This ruleset is designed to strictly follow the specifications.

## 2.0.0-next.2

### Patch Changes

- Updated @redocly/config to v0.24.3.

## 2.0.0-next.1

### Minor Changes

- Extracted `nullable` validation from the `struct` rule into a new `nullable-type-sibling` rule for OpenAPI 3.0. This allows users to disable `nullable` validation separately from other structural checks.
- Added the `no-duplicated-tag-names` rule to check for duplications in the `tags` field in API descriptions.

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
- Added support for `extends` bundling and array-based plugin configuration.
  Fixed the extends order in the configuration.
- Removed support for the deprecated `assert/` prefix in configurable rules. Use `rule/` prefix instead.
- Migrated the codebase to ES Modules from CommonJS, bringing improved code organization and better support for modern JavaScript features.
  Update to Node.js version 20.19.0+, 22.12.0+, or 23+.
- Streamlined Redocly configuration interfaces for improved developer experience.
  Removed `StyleguideConfig` class in favor of the unified `Config` class.
  Removed `getMergedConfig` function - use `Config.forAlias()` method instead to retrieve API-specific configurations.

### Minor Changes

- Added `x-security` extension for Respect that enables secure handling of authentication in Arazzo workflows.
  Use this extension to:
  - Define security schemes at the step level using either predefined schemes or inline definitions
  - Pass values of secrets (passwords, tokens, API keys)
  - Support multiple authentication types including API Key (query, header, or cookie), Basic Authentication, Bearer Token, Digest Authentication, OAuth2, and OpenID Connect
  - Automatically transform security parameters into appropriate HTTP headers or query parameters

### Patch Changes

- Fixed an issue where the `ignoreLastPathSegment` option of the `path-segment-plural` rule had no effect if the path contained only one segment, resulting in an error.
- Updated @redocly/config to v0.24.1.
- Fixed Redocly CLI to correctly read `residency` from the Redocly configuration file.
- Fixed incorrect validation logic for the `constructor` property.

## 1.34.2

### Patch Changes

- Enhanced performance by pre-calculating the config type tree.

## 1.34.1

## 1.34.0

## 1.33.1

## 1.33.0

## 1.32.2

### Patch Changes

- Updated @redocly/config to v0.22.0.
- Fixed the `no-invalid-schema-examples` rule that incorrectly validated nullable OpenAPI 3.0 schemas.

## 1.32.1

### Patch Changes

- Fixed the `x-example` property in Swagger 2.0 to accept any data type, rather than requiring it to be an object.

## 1.32.0

### Minor Changes

- Added support for linting, preprocessors, decorators, and type extensions for Overlay v1 documents.

### Patch Changes

- Updated OAS3 Schema type definition to correct `type` keyword enum, removed `null`.

## 1.31.3

### Patch Changes

- Changed validation to ensure both (1.0.0 or 1.0.1) Arazzo version works with Respect.

## 1.31.2

### Patch Changes

- Updated @redocly/config to v0.21.0.

## 1.31.1

## 1.31.0

## 1.30.0

### Patch Changes

- Updated `operation-tag-defined` built-in rule to verify tags are defined on the operation prior to matching them to a global tag.

## 1.29.0

### Minor Changes

- Added the `no-schema-type-mismatch` rule.
- Added typings and interfaces for Overlay Specification v1.0.0.

### Patch Changes

- Added validation to ensure only Arazzo version 1.0.1 is used, helping users stay on the supported version.
- Fixed an issue where the `no-invalid-media-type-examples` rule crashed instead of reporting an error when it failed to resolve an example from a $ref.

## 1.28.5

## 1.28.4

## 1.28.3

### Patch Changes

- Added support for the `query` HTTP method in Arazzo operation definitions to enhance API interaction capabilities.

## 1.28.2

### Patch Changes

- Added support for Arazzo version 1.0.1 in Respect validation rules.

## 1.28.1

### Patch Changes

- Resolved an issue where overrides for the severity of configurable rules raised warnings when validating the config.

## 1.28.0

### Minor Changes

- Switched to using native `fetch` API instead of `node-fetch` dependency, improving performance and reducing bundle size.

### Patch Changes

- Removed support for `in: body` parameters due to Arazzo specification updates.
- Updated typings for OAS 3.0 and OAS 3.1 Schemas.

## 1.27.2

### Patch Changes

- Updated the `sideNavStyle` configuration schema to include the `path-only` option.
- Updated @redocly/config to v0.20.1.

## 1.27.1

### Patch Changes

- Fixed an issue where running the `preview` command failed because one of its dependencies could not be resolved.
  The issue occurred when Realm was not installed in the `node_modules` of the project.

## 1.27.0

### Minor Changes

- Added the ability to override default problem messages for built-in rules.

### Patch Changes

- Updated Respect validation rules.

## 1.26.1

### Patch Changes

- Removed the `no-actions-type-end` Respect rule.
- Removed unused lodash.isequal dependency.

## 1.26.0

### Minor Changes

- Introduced the `struct` rule and deprecated the `spec` rule.
  Added the `spec` ruleset, which enforces compliance with the specifications.

### Patch Changes

- Updated `sourceDescriptions` to enforce a valid type field, ensuring compliance with the Arazzo specification.

## 1.25.15

### Patch Changes

- Removed the support of the `x-expect` extension for Arazzo.
- Updated @redocly/config to v0.17.0.

## 1.25.14

### Patch Changes

- Resolved an issue where overrides for the severity of configurable rules were ignored.

## 1.25.13

### Patch Changes

- Added the possibility to skip configurable rules using the `--skip-rule` option.

## 1.25.12

### Patch Changes

- Fixed an issue where valid Redocly tokens were not recognized.

## 1.25.11

### Patch Changes

- Fixed an issue with the `remove-x-internal` decorator where bundling API descriptions containing discriminators could fail when using **Node.js** v17 or earlier.
- Fixed API descriptions bundling. Previously, schemas containing nulls in examples were causing failures.

## 1.25.10

### Patch Changes

- Fixed `component-name-unique` problems to include correct location.
- Fixed the `remove-x-internal` decorator, which was not removing the reference in the corresponding discriminator mapping while removing the original `$ref`.
- Updated @redocly/config to v0.16.0.

## 1.25.9

### Patch Changes

- Updated @redocly/config to v0.15.0.

## 1.25.8

### Patch Changes

- Fixed bundling with the `--dereferenced` option. Previously, references to external files were not substituted with references to components, causing them to become invalid.
- Fixed an issue where using `externalValue` as a property name was causing the API description validation process to fail.

## 1.25.7

### Patch Changes

- Removed the support of the `x-inherit` extension for Arazzo description files.

## 1.25.6

### Patch Changes

- Changed the `x-operation` extension in Arazzo, enabling users to make requests with this extension without an API description file.
- Removed support of the `x-assert` extension for Arazzo.
- Removed the support of the `x-parameters` extension for Arazzo description files.

## 1.25.5

### Patch Changes

- Fixed an issue where the bundle command did not resolve links in `externalValue`.
- Fixed an issue where the plugins in external NPM packages could not be resolved if the CLI package was installed globally.

## 1.25.4

### Patch Changes

- Updated @redocly/config to v0.12.1.

## 1.25.3

### Patch Changes

- Updated @redocly/config to v0.11.0.

## 1.25.2

### Patch Changes

- Fixed `camelCase` assertion for single-letter values.

## 1.25.1

### Patch Changes

- Added additional checks to `criteria-unique` Arazzo rule.

## 1.25.0

### Minor Changes

- Added a mechanism that resolves plugin properties specific to the Reunite-hosted product family.
- Added a cache for resolved plugins to ensure that plugins are only instantiated once during a single execution.

## 1.24.0

### Minor Changes

- Added Respect and Arazzo rules: `no-criteria-xpath`, `no-actions-type-end`, `criteria-unique`.

### Patch Changes

- Updated @redocly/ajv to v8.11.2.
- Fixed an issue where custom rules were not applied to Arazzo descriptions.

## 1.23.1

## 1.23.0

## 1.22.1

### Patch Changes

- Fixed an issue where resolving config in the browser always threw an error.

## 1.22.0

### Minor Changes

- Updated the Arazzo validation types for workflows input, parameter objects, and criteria to match the specification.
- Added Arazzo rulesets so that users can customize their linting rules for this format.

### Patch Changes

- Updated @redocly/config to v0.10.1.

## 1.21.1

### Patch Changes

- Updated @redocly/config to v0.10.0.

## 1.21.0

## 1.20.1

## 1.20.0

### Minor Changes

- Added support for ESM plugins and importing of plugins directly from npm package: `@vendor/package/plugin.js` instead of `./node_modules/@vendor/package/plugin.js`.
- Added `info-license-strict` rule as a replacement of the `info-license-url` to support the OpenAPI 3.1 changes to allow identifier or URL license details.
- Changed plugins format to export a function instead of an object for compatibility with other Redocly products. The backwards compatibility with an old format of plugins is maintained.

### Patch Changes

- Updated @redocly/config to v0.9.0.

## 1.19.0

### Minor Changes

- Added support for AsyncAPI 3.0 description linting.

### Patch Changes

- Fixed an issue where `patternProperties` incorrectly caused linting errors due to a missing `PatternProperties` node.

## 1.18.1

### Patch Changes

- Allowed the `theme.openapi` configuration option to accept settings specific to Redoc 2.x and earlier.
- Fixed an issue in the OpenAPI `spec` rule where `dependentSchemas` was parsed as an array.
  It is now correctly parsed as a map.
- Fixed bundling of `$refs` inside `patternProperties`.
- Updated AsyncAPI v2 typings to abide by JSON Schema draft-07 specification.

## 1.18.0

### Minor Changes

- Added support for Arazzo description linting.

### Patch Changes

- Removed `additionalItems` from OAS 3.0.x typings. This keyword is not supported by the specification.

## 1.17.1

### Patch Changes

- Added JSON Schema draft 2019-09+ validation keyword - `dependentRequired`.
- Updated @redocly/config to v0.6.2.

## 1.17.0

### Minor Changes

- Changed resolution process to include extendedTypes and plugins before linting.

### Patch Changes

- Added support for the `contentSchema` keyword to parse as a schema instance.

## 1.16.0

### Minor Changes

- Users can run the CLI tool behind a proxy by using `HTTP_PROXY` or `HTTPS_PROXY` environment variables to configure the proxy settings.

## 1.15.0

### Minor Changes

- Made `redocly.yaml` validation consistent with the general Redocly config.

### Patch Changes

- Fixed `no-invalid-media-type-examples`, `no-invalid-parameter-examples`, and `no-invalid-schema-examples` rules which allowed falsy example values to pass for any schema.

## 1.14.0

### Minor Changes

- Added the ability to exclude some operations or entire paths from the `security-defined` rule.

## 1.13.0

### Minor Changes

- Added support for the linting command to output markdown format.

## 1.12.2

### Patch Changes

- Improved the experience when the config file doesn't exist or isn't found.

## 1.12.1

### Patch Changes

- Improved loading of configuration files in environments different from Node.js.

## 1.12.0

### Patch Changes

- Improved caching for external configuration resources.

## 1.11.0

### Minor Changes

- Added support for a `github-actions` output format for the `lint` command to annotate reported problems on files when used in a GitHub Actions workflow.

### Patch Changes

- Fixed [`no-invalid-media-type-examples`](https://redocly.com/docs/cli/rules/no-invalid-media-type-examples/) rule `externalValue` example validation.
- Process remove-unused-components rule transitively; components are now removed if they were previously referenced by a removed component.

## 1.10.6

### Patch Changes

- Added a type tree for the `metadata-schema` rule.

## 1.10.5

### Patch Changes

- Updated license text for date and organization naming accuracy.

## 1.10.4

### Patch Changes

- Added a platform check so `@redocly/openapi-core` can support running inside a worker.
- Allowed additional properties in `theme.openapi` config schema to enable libraries that use `@redocly/openapi-core` for configuration linting to extend this part of the schema.

## 1.10.3

### Patch Changes

- Reverted "Users can run the CLI tool behind a proxy by using HTTP_PROXY or HTTPS_PROXY environment variables to configure the proxy settings" temporary.

## 1.10.2

### Patch Changes

- Users can run the CLI tool behind a proxy by using `HTTP_PROXY` or `HTTPS_PROXY` environment variables to configure the proxy settings.

## 1.10.1

### Patch Changes

- fix: Revert "Users can run the CLI tool behind a proxy by using HTTP_PROXY or HTTPS_PROXY environment variables to configure the proxy settings" temporary.

## 1.10.0

### Minor Changes

- Users can run the CLI tool behind a proxy by using `HTTP_PROXY` or `HTTPS_PROXY` environment variables to configure the proxy settings.

## 1.9.1

### Patch Changes

- Fixed a bug with resolving $refs to file names that contain the hash symbol.

## 1.9.0

### Minor Changes

- Added new `no-required-schema-properties-undefined` rule to check if each required schema property is defined.

### Patch Changes

- Fixed an issue where `$ref`s ending in `#` (instead of `#/`) would break the application.

## 1.8.2

## 1.8.1

## 1.8.0

## 1.7.0

### Patch Changes

- Fix schema type of AsyncAPI operation tags
- Fixed a problem where the linter incorrectly returned an error for valid examples that contain references.

## 1.6.0

### Minor Changes

- Added the ability to use `$ref` in the Redocly config file. This ability allows users to split up big config files and maintain their constituent parts independently.

## 1.5.0

### Minor Changes

- Added new rule `array-parameter-serialization` to require that serialization parameters `style` and `explode` are present on array parameters.

## 1.4.1

### Patch Changes

- OpenAPI 3.1.x defaults to JSON Schema draft 2020-12 and the value of property names defined in `properties` was updated since OpenAPI 3.0.x and JSON Schema draft-04.

  In the new JSON Schema specification, each property value within a `properties` schema accepts a `boolean` or `object` schema.

  https://json-schema.org/draft/2020-12/json-schema-core#section-10.3.2.1

- Fixed incorrect browser detection by removing check for 'self' as Bun also exposes it by default.

## 1.4.0

### Minor Changes

- Added `recommended-strict` ruleset which uses the same rules as `recommended` but with the severity level set to `error` for all rules.

## 1.3.0

### Minor Changes

- Added the possibility to configure the linting severity level of the configuration file for all CLI commands.
  Redocly CLI will exit with an error if there are any issues with the configuration file, and the severity is set to `error`.

## 1.2.1

### Patch Changes

- Fixed an issue with nested refs in the `join` command.
- Fixed pattern for no-server-example.com rule to improve detection accuracy.
- Changed the report location for `pattern` and `notPattern` assertions to be more precise.
- Updated `unevaluatedItems` type definition to resolve either boolean or object schema per JSON Schema 2019-09 specification.
- Enhanced public API by small typescript typing fix and exporting new function `bundleFromString`.

## 1.2.0

### Minor Changes

- Added support for linting AsyncAPI v2 files, so that a wider range of API descriptions can use the Redocly linting workflow.

### Patch Changes

- Renamed API definition to API description for consistency.

## 1.1.0

### Minor Changes

- Added `ignoreCase` option for `tags-alphabetical` rule.

### Patch Changes

- Fixed an issue where the `--remove-unused-components` option removed used components that were referenced as child objects.
- Updated Redocly config validation.
- Fixed the location pointer when reporting on the `no-path-trailing-slash` rule.

## 1.0.2

## 1.0.1

### Patch Changes

- Fixed empty custom rules having severity in default rulesets.

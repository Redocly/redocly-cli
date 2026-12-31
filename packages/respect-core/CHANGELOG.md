# @redocly/respect-core

## 2.100.0

### Patch Changes

- Reverted the fix of 2.99.0 for a schema with a `$dynamicAnchor` in Respect and the `drift` command.

  **Warning:** A run of Respect or `drift` fails with `resolves to more than one schema` when several `$ref`s point to a schema with a `$dynamicAnchor`, or when two schemas hold a `$dynamicAnchor` with the same name.
  To keep the run working, replace the `$dynamicRef` with a `$ref`, and remove the `$dynamicAnchor`.

- Fixed an issue where the TypeScript types of `@redocly/respect-core` relied on the `json-schema-to-ts` package without listing it as a dependency.
  The Arazzo types of `@redocly/respect-core` and `@redocly/openapi-core` follow the Arazzo Specification more closely, for example a `Replacement` requires its `target` and `value`.
- Fixed an issue where an inserted value with a quote made a JSON Lines request body invalid in Respect.
  If you escaped such values by hand, such as `a\"b`, remove the escapes.
- Fixed an issue where Respect sent a JSON request body written as text in a step, such as `{"id": {$inputs.id}}`, as a JSON string.
- Updated @redocly/openapi-core to v2.100.0.

## 2.99.0

### Minor Changes

- Added support for the URL or the file path of an API description as a key in the `--server` option of the `respect` command.
  Such an override applies to the API description in every Arazzo file of the run, also when a called workflow is in a file that names the API differently.
  Added a warning for a `--server` override that matches no API description.

### Patch Changes

- Fixed an issue where Respect rejected an Arazzo description when its URL or file name didn't end with `.yaml`, `.yml`, or `.json`, such as a URL with a query string.
- Fixed an issue where Respect and the `drift` command failed on a schema with an `$id`, an `$anchor`, or a `$dynamicAnchor` when several `$ref`s pointed to it.
- Fixed an issue where Respect didn't find the operation of an `operationPath` with percent-encoded characters, such as `%7BorderId%7D` for `{orderId}`.
- Fixed an issue where Respect ran out of memory when workflows called each other without end.
  A step that calls a workflow counts towards `--max-steps`, so such a run ends at the limit.

  **Warning:** A run with steps that call workflows reaches the limit sooner.
  If a run fails with `Max steps (2000) reached`, raise the limit with `--max-steps`.

- Fixed an issue where the `generate-arazzo` command wrote an `operationPath` that Respect could not resolve for an operation without an `operationId` when its path had several segments.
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
- Fixed an issue where a step failed without sending a request when the `url` of its `x-operation` used `$inputs`.
- Updated @redocly/openapi-core to v2.99.0.

## 2.98.0

### Minor Changes

- Added the inputs and outputs of each workflow, and the outputs of each step that defines them, to the JSON logs of the `respect` command.

### Patch Changes

- Fixed an issue where Respect couldn't load an Arazzo source description by its URL, or by a relative path from an Arazzo description loaded from a URL.
- Fixed an issue where an Arazzo description loaded from a URL could make Respect send any local file with `$file()`.

  **Warning:** In an Arazzo description loaded from a URL, a step that uses `$file()` fails.
  To send a file, run a local copy of the description.

- Updated @redocly/openapi-core to v2.98.0.

## 2.97.0

### Patch Changes

- Updated @redocly/openapi-core to v2.97.0.

## 2.96.0

### Patch Changes

- Fixed an issue where Respect displayed password values in the messages of failed checks, such as the part of the response body that a failed schema check quotes.
- Fixed an issue where Respect failed the content-type check when the OpenAPI description declared a media type with a parameter, such as `application/json; charset=utf-8`.
  For these media types, Respect also skipped the schema check, didn't mask password fields, and left the schema properties out of `--coverage`.
- Updated @redocly/openapi-core to v2.96.0.

## 2.95.1

### Patch Changes

- Fixed an issue where Respect lost values in `application/x-www-form-urlencoded` request bodies.
  All values of a repeated name in a string payload are sent, an array field is sent once per item instead of comma-joined, and a nested object is sent as JSON instead of `[object Object]`.
- Fixed an issue where Respect sent a JSON request body as `[object Object]` when the request content type had a parameter, such as `application/json; charset=utf-8`.
  With such content types, Respect also sent `multipart/form-data` files as text, split `application/x-www-form-urlencoded` input values at `&`, and didn't mask passwords in the `--verbose` output.
- Updated @redocly/openapi-core to v2.95.1.

## 2.95.0

### Patch Changes

- Updated @redocly/openapi-core to v2.95.0.

## 2.94.1

### Patch Changes

- Fixed an issue where the response schema check in Respect left out some errors or failed with a `Cannot read properties of null` error.
  Updated the response schema and header checks to print each message once and to shorten a failing value that takes many lines.
- Updated @redocly/openapi-core to v2.94.1.

## 2.94.0

### Patch Changes

- Updated @redocly/openapi-core to v2.94.0.

## 2.93.0

### Minor Changes

- Added the `--allow-additional-properties` option to the `respect` command, and the `allowAdditionalProperties` option to the `run` function of `@redocly/respect-core`.
  With the option, the schema check accepts response properties that the schema doesn't describe.

### Patch Changes

- Fixed an issue where the Respect response schema check failed with `Ajv error` for OpenAPI 3.0 descriptions that used a boolean `exclusiveMinimum` or `exclusiveMaximum`.
  If an OpenAPI 3.0 description uses the numeric form of these keywords, use the boolean form or update the description to OpenAPI 3.1.
- Updated @redocly/openapi-core to v2.93.0.

## 2.92.0

### Patch Changes

- Fixed an issue where the response schema check in Respect failed with `type must be string` for a binary response body.
  For example, the check failed on an `image/png` image described with `type: string` and `format: binary`.
- Fixed an issue where Respect did not mask a secret in the request URL when the secret contained `*`, or a space together with `!`, `'`, `(`, or `)`.
- Fixed the encoding of parameter values in Respect.
  Path parameter values are percent-encoded, and `allowReserved` from the OpenAPI description applies to the values that a step sets.
  `x-allowReserved` of a reusable parameter is no longer ignored.
- Updated @redocly/openapi-core to v2.92.0.

## 2.91.0

### Minor Changes

- Added an experimental `--coverage` option to the `respect` command, which displays how much of each OpenAPI source description the executed steps covered.
  Use it with `--verbose` to list what no step covered, or with `--json-output` to save the coverage in the JSON logs.
- Added `format` validation to the workflow inputs check in Respect.
  An input that does not match its `format`, such as `format: date`, produces a warning, and the workflow still runs.

### Patch Changes

- Fixed an issue where the response schema check in Respect failed with the `compare is not a function` error when the schema used `formatMinimum` or another format comparison keyword.
  Respect ignores these keywords because they are not part of JSON Schema.
- Fixed an issue where Respect cut off `--input` and `--server` values, and values in a `Cookie` header parameter, at the second `=` character, such as the padding of a base64 token.
- Updated @redocly/openapi-core to v2.91.0.

## 2.90.0

### Patch Changes

- Updated @redocly/openapi-core to v2.90.0.

## 2.89.0

### Minor Changes

- Added the `spec-reusableObject-reference-defined` rule for Arazzo descriptions.
  The rule reports a Reusable Object whose `reference` does not link to a parameter, a success action, or a failure action defined in `components`.
- Removed support for Node.js 20, which reached end-of-life on April 30, 2026.
  Update to Node.js 22.13.0 or higher.

### Patch Changes

- Fixed an issue where Respect could not resolve a Reusable Object that referenced a component whose name contains a dot, such as `$components.parameters.page.size`.
- Updated @redocly/openapi-core to v2.89.0.

## 2.88.0

### Patch Changes

- Fixed an issue where the `spec-step-operationId-resolved` rule did not report a step with a plain `operationId` in an Arazzo description that defined several non-`arazzo` source descriptions.
  Use the `$sourceDescriptions.<name>.<operationId>` form in such a description.
- Fixed an issue where the `outputs-defined` rule did not check the `context` of a criterion for references to a step, a workflow, or an output that is not defined.
- Fixed an issue where `lint` reported an output whose name contains a dot, such as `order.status`, as not defined, and `respect` failed to read its value.
- Fixed an issue where Respect did not mask a response header described with `format: password`.
- Fixed an issue where Respect did not mask a `format: password` value nested under `allOf`, `anyOf`, `oneOf` or array `items`.
- Updated @redocly/openapi-core to v2.88.0.

## 2.87.0

### Patch Changes

- Fixed an issue where the `struct` rule did not report an `arazzo` field that was not a version number of the Arazzo specification, such as `1.0.x`.
- Fixed an issue where a digest security scheme ignored the order of `x-security` entries.
  The scheme overrode the `Authorization` header set by a later entry, and its first request sent the `Authorization` header set by an earlier entry or by a parameter.
- Fixed an issue where Respect failed with `r.trim is not a function` when a bearer, OAuth2, or OpenID Connect token in `x-security` was written as a number.
- Updated @redocly/openapi-core to v2.87.0.

## 2.86.0

### Minor Changes

- Added the `RESPONSE_HEADER_CHECK` check to Respect to verify that responses include the required headers and that header values match the API description.
  To relax the check, use `--severity RESPONSE_HEADER_CHECK=warn` or `--severity RESPONSE_HEADER_CHECK=off`.

### Patch Changes

- Fixed an issue where `lint` reported false `outputs-defined` errors and `respect` didn't run an Arazzo description when two workflows had steps with the same `stepId`.
  Two workflows can use the same `stepId` without false errors, and the rule reports a reference to a step of another workflow.
- Updated @redocly/openapi-core to v2.86.0.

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

- Fixed an issue where Respect could take a long time to evaluate a string with many unclosed `$faker` calls.
- Fixed an issue where Respect failed with the `Maximum call stack size exceeded` error when more than one Arazzo file in a run used the same OpenAPI description with a recursive schema.
- Fixed an issue where Respect failed with the `Maximum call stack size exceeded` error when a workflow `inputs` schema was recursive.
- Fixed an issue where Respect did not evaluate a runtime expression with a name that starts with a digit, an underscore, or a hyphen, such as `$inputs._token`, or an `$inputs` expression with a JSON Pointer, such as `$inputs.customer#/name`.
- Fixed an issue where Respect didn't evaluate runtime expressions with characters that the Arazzo specification allows in JSON Pointers or query and path parameter names.
- Updated @redocly/openapi-core to v2.85.0.

## 2.84.0

### Minor Changes

- Added support for the OAuth2 `clientCredentials` and `password` flows to the `x-security` extension in Respect.

### Patch Changes

- Fixed an issue where the `struct` rule didn't report an Arazzo criterion that has a `type` and no `context`.
- Fixed an issue where the `struct` rule reported an Arazzo request body that had no `payload`, even though the field was optional.
- Fixed an issue where Respect failed steps that called a workflow from a previously run Arazzo description with `Property time is not expected here` and `Property checks is not expected here` errors.
- Fixed an issue where the Respect schema check failed with the `Ajv error: Maximum call stack size exceeded` message when a response schema had a discriminator with many values.
- Fixed an issue where the Respect schema check failed with the `Ajv error: discriminator: requires oneOf or anyOf composite keyword` message when a response schema had a `discriminator` without `oneOf` or `anyOf`.
  Respect checks such a response against the rest of the schema.
- Fixed an issue where Respect ignored the `rfc9535` version of a `jsonpath` criterion.
  A criterion with `type: { type: jsonpath, version: rfc9535 }` queries its `context` value the same way as a Selector Object, so `$[?(@.category == "dessert")]` filters the items of a list.
- Fixed an issue where Respect failed a step with the `Maximum call stack size exceeded` error when a request or a response was described with a recursive schema.
  Respect checks a response against a recursive schema instead of skipping the schema check with a warning.
- Fixed an issue where the Respect schema check failed with the `must have required property` message when a response did not have a required property that is marked `writeOnly` through `allOf`.
- Updated @redocly/openapi-core to v2.84.0.

## 2.83.0

### Minor Changes

- Added the `spec-step-parameters-in-required` rule for Arazzo descriptions.
  It reports a step or workflow parameter without the `in` field, unless it only reaches steps that use `workflowId`.
- Added support for Arazzo 1.1.0 Selector Objects with a `jsonpath` or `jsonpointer` type to the `respect` command.
  A Selector Object in step or workflow `outputs`, a parameter value, a request body payload, or a replacement value gives the data that the selector picks from its `context`.

### Patch Changes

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
- Updated @redocly/openapi-core to v2.83.0.

## 2.82.0

### Minor Changes

- Added the `spec-action-workflowId-defined` rule for Arazzo descriptions.
  It reports a success or failure action whose `workflowId` does not reference an existing workflow.

### Patch Changes

- Fixed an issue where the `spec-sourceDescriptions-defined` rule reported the `workflowId` of a success or a failure action with the `end` type.
- Fixed an issue where Respect failed a step when its `end` action had a `workflowId` that did not reference an existing workflow.
  The `workflowId` of an `end` action is not relevant, so Respect no longer resolves it.
- Updated @redocly/openapi-core to v2.82.0.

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

### Patch Changes

- Updated @redocly/openapi-core to v2.81.0.

## 2.80.0

### Minor Changes

- Added the `spec-action-mutually-exclusive-fields` rule for Arazzo descriptions.
  The rule reports a success or failure action that uses both `stepId` and `workflowId`.
- Added the `spec-outputs-invalid-map-name` rule for Arazzo descriptions.
  The rule reports a workflow or step output name that does not match the regular expression `^[a-zA-Z0-9\.\-_]+$`, as the Arazzo specification requires.

### Patch Changes

- Fixed an issue where the `struct` rule didn't report an empty `successCriteria` list of an Arazzo step or an empty `criteria` list of a success action.
- Fixed an issue where the `struct` rule didn't report an Arazzo workflow with an empty `steps` list.
- Fixed an issue where the `struct` rule didn't report an Arazzo description with an empty `workflows` list.
- Fixed an issue where Respect left the runs of the workflows from a `dependsOn` list out of the results.
- Fixed an issue where `respect` reported `unexpected error` instead of `global timeout error` for a workflow when the execution timeout stopped a workflow from its `dependsOn` list.
- Fixed an issue where `respect` reported a valid decimal value, such as `98.8` for `multipleOf: 0.1`, in a response or in workflow inputs.
- Fixed an issue where `respect` counted steps that sent no request, such as the steps skipped after the execution timeout, in `totalRequests` of the JSON output.
- Updated @redocly/openapi-core to v2.80.0.

## 2.79.0

### Minor Changes

- Added the `composeJsonLogs` function, which builds the JSON logs from the results of `run`.
- Removed the `RESET_ESCAPE_CODE` export, and the top-level `globalTimeoutError` field of the `JsonLogs` type, which the JSON logs never contained at that level.

### Patch Changes

- Fixed an issue where `respect` runs that overlap in one process reset each other's execution timeout.
- Fixed an issue where `respect` counted and listed a request twice in the JSON output when the execution timeout ended the retries of a step.
- Fixed an issue where `respect` waited for a retry or ran a sub-workflow step after the execution timeout, and reported `globalTimeoutError: false` in the JSON output when the timeout ended a retry.
- Fixed an issue where Respect counted a step that calls a workflow as a request in `totalRequests` of the JSON output when the step reported a failed check of its own.
- Fixed an issue where Respect skipped the `successCriteria` of a step that calls a workflow with `workflowId`.
  Respect checks them against the outputs of the called workflow, read as `$outputs`.
  A failed criterion fails the step and runs its `onFailure` actions.
  The criteria and the parameters of the step's `onSuccess` and `onFailure` actions read `$outputs` the same way.
- Fixed an issue where Respect ran the `onSuccess` actions and the next steps after a step that calls a workflow failed to resolve one of its `outputs`.
  The step runs its `onFailure` actions, and the workflow ends when it has none.
- Updated @redocly/openapi-core to v2.79.0.

## 2.78.0

### Minor Changes

- Added a warning to the `respect` command for workflow inputs that don't match the workflow's `inputs` schema.
  The workflow still runs with the inputs as given.
- Added support for the `querystring` parameter location of Arazzo 1.1.0 and OpenAPI 3.2 to the `respect` command.
  A step or workflow parameter with `in: querystring` sets the whole query string of the request.
  A step without `parameters` takes a required `querystring` parameter from the OpenAPI description, the same way as the other parameters.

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
- Fixed an issue where the `verboseLog` of a step in the Respect results kept path parameter placeholders, such as `{orderId}`, in `host` instead of the values sent in the request.
- Fixed an issue where Respect printed a secret path parameter of an `x-operation` URL unmasked in the request URL of the `--verbose` output.
- Updated @redocly/openapi-core to v2.78.0.

## 2.77.0

### Patch Changes

- Changed JSON Pointers in `respect` runtime expressions to accept every character that the Arazzo grammar allows, so put a space before `&&` that follows a pointer, as in `$response.body#/flag && $statusCode == 200`.
- Added support for the `~0` and `~1` escapes in JSON Pointers of `respect` runtime expressions, so a pointer can reach a key that contains `~` or `/`.
- Fixed an issue where `respect` reported an unresolved workflow output instead of the failed step that caused it, and stopped the other workflows of the file.
- Fixed an issue where `respect` could run values from API responses and step outputs as code when it evaluated runtime expressions.
- Changed `respect` runtime expressions to read a backslash in a string literal as written, so `"a\nb"` no longer contains a newline.
- Updated @redocly/openapi-core to v2.77.0.

## 2.76.0

### Patch Changes

- Fixed an issue where `respect` sent `cnonce="undefined"` in every HTTP Digest `Authorization` header instead of a random client nonce.
- Fixed an issue where `respect` failed HTTP Digest authentication when the server's `WWW-Authenticate` header had no `opaque` parameter.
- Fixed an issue where `respect` failed HTTP Digest authentication when a value in the server's `WWW-Authenticate` header contained `=` or `,`, such as a base64 nonce with padding.
- Updated @redocly/openapi-core to v2.76.0.

## 2.75.0

### Patch Changes

- Updated @redocly/openapi-core to v2.75.0.

## 2.74.0

### Patch Changes

- Updated @redocly/openapi-core to v2.74.0.

## 2.73.0

### Patch Changes

- Updated @redocly/openapi-core to v2.73.0.

## 2.72.1

### Patch Changes

- Updated @redocly/openapi-core to v2.72.1.

## 2.72.0

### Patch Changes

- Fixed an issue where `respect` ignored the `dataValue` field of OpenAPI 3.2 examples when a step took its parameters or request body from the API description.
- Fixed an issue where `respect` ignored parameters defined on a path item when a step used `operationId` and took its request data from the API description.
- Updated @redocly/openapi-core to v2.72.0.

## 2.71.2

### Patch Changes

- Updated @redocly/openapi-core to v2.71.2.

## 2.71.1

### Patch Changes

- Updated @redocly/openapi-core to v2.71.1.

## 2.71.0

### Patch Changes

- Updated @redocly/openapi-core to v2.71.0.

## 2.70.0

### Patch Changes

- Updated @redocly/openapi-core to v2.70.0.

## 2.69.0

### Patch Changes

- Updated @redocly/openapi-core to v2.69.0.

## 2.68.0

### Minor Changes

- Added support for the `parameters` field of Arazzo 1.1.0 success and failure actions to the `respect` command.
  When an action references a workflow with `workflowId`, `respect` passes the action's parameters to that workflow as inputs.

### Patch Changes

- Fixed an issue where `respect` didn't retry a step when its `retry` failure action had no `retryLimit`.

  **Note:** Previously, a workflow continued with the next step after a step had failed and used up its retries.

- Fixed an issue where `respect` skipped a `retry` failure action after an earlier `retry` action of the same step had used up its retries.
- Updated @redocly/openapi-core to v2.68.0.

## 2.67.1

### Patch Changes

- Fixed an issue where the `respect` command kept the inputs that a step passed to a workflow in the same file.
  Later runs of that workflow used them instead of their `--input` values or schema defaults.
- Updated @redocly/openapi-core to v2.67.1.

## 2.67.0

### Patch Changes

- Updated @redocly/openapi-core to v2.67.0.

## 2.66.1

### Patch Changes

- Updated @redocly/openapi-core to v2.66.1.

## 2.66.0

### Patch Changes

- Updated @redocly/openapi-core to v2.66.0.

## 2.65.1

### Patch Changes

- Updated @redocly/openapi-core to v2.65.1.

## 2.65.0

### Patch Changes

- Updated @redocly/openapi-core to v2.65.0.

## 2.64.1

### Patch Changes

- Fixed an issue where the `respect` command altered string values in runtime expressions that contained a dot followed by a digit.
  For example, a token read through `$response.body#/token` or a quoted value in success criteria.
- Updated @redocly/openapi-core to v2.64.1.

## 2.64.0

### Patch Changes

- Updated @redocly/openapi-core to v2.64.0.

## 2.63.0

### Patch Changes

- Updated @redocly/openapi-core to v2.63.0.

## 2.62.2

### Patch Changes

- Updated @redocly/openapi-core to v2.62.2.

## 2.62.1

### Patch Changes

- Updated @redocly/openapi-core to v2.62.1.

## 2.62.0

### Patch Changes

- Updated @redocly/openapi-core to v2.62.0.

## 2.61.0

### Patch Changes

- Updated @redocly/openapi-core to v2.61.0.

## 2.60.0

### Patch Changes

- Updated @redocly/openapi-core to v2.60.0.

## 2.59.0

### Patch Changes

- Updated @redocly/openapi-core to v2.59.0.

## 2.58.2

### Patch Changes

- Updated @redocly/openapi-core to v2.58.2.

## 2.58.1

### Patch Changes

- Updated @redocly/openapi-core to v2.58.1.

## 2.58.0

### Patch Changes

- Updated @redocly/openapi-core to v2.58.0.

## 2.57.0

### Patch Changes

- Updated @redocly/openapi-core to v2.57.0.

## 2.56.1

### Patch Changes

- Updated @redocly/openapi-core to v2.56.1.

## 2.56.0

### Patch Changes

- Fixed an issue where `respect` failed with an unexpected error when a step used an `operationId` without the `$sourceDescriptions.<name>.` prefix and the Arazzo file also listed an `arazzo` source description.
  Such `operationId`s are looked up in the `openapi` source descriptions only.
- Updated @redocly/openapi-core to v2.56.0.

## 2.55.0

### Patch Changes

- Fixed `respect` so known secrets are masked in non-JSON request bodies, such as `application/x-www-form-urlencoded` token requests.
- Fixed `respect` so a step fails with a clear error when a runtime expression embedded in a string has no value, such as `Bearer {$outputs.accessToken}`.
- Updated @redocly/openapi-core to v2.55.0.

## 2.54.3

### Patch Changes

- Updated @redocly/openapi-core to v2.54.3.

## 2.54.2

### Patch Changes

- Updated @redocly/openapi-core to v2.54.2.

## 2.54.1

### Patch Changes

- Updated @redocly/openapi-core to v2.54.1.

## 2.54.0

### Patch Changes

- Updated @redocly/openapi-core to v2.54.0.

## 2.53.3

### Patch Changes

- Fixed `respect` so a same-workflow `goto` no longer cleared `$steps` outputs from steps that already ran.
  Previously, this broke $steps expressions in the target step.
- Updated @redocly/openapi-core to v2.53.3.

## 2.53.2

### Patch Changes

- Updated @redocly/openapi-core to v2.53.2.

## 2.53.1

### Patch Changes

- Updated @redocly/openapi-core to v2.53.1.

## 2.53.0

### Patch Changes

- Updated @redocly/openapi-core to v2.53.0.

## 2.52.1

### Patch Changes

- Updated @redocly/openapi-core to v2.52.1.

## 2.52.0

### Patch Changes

- Updated @redocly/openapi-core to v2.52.0.

## 2.51.2

### Patch Changes

- Updated @redocly/openapi-core to v2.51.2.

## 2.51.1

### Patch Changes

- Fixed an issue where `generate-arazzo` produced a malformed remote description URL in `sourceDescriptions` (`https://` collapsed to `https:/`) when `--output-file` was provided.
- Fixed an issue where `$faker.string.email()` used without options generated addresses at the `undefined.com` domain.
- Updated `@faker-js/faker` to the `10.6.0` version to resolve the high severity advisory `GHSA-qxc2-j82w-r537`.
- Updated @redocly/openapi-core to v2.51.1.

## 2.51.0

### Patch Changes

- Fixed an issue where `respect` and the `x-security-scheme-required-values` rule incorrectly rejected `x-security` HTTP schemes written with non-lowercase casing (such as `Basic`, `Bearer`, or `Digest`).
  RFC 7235 scheme names are case-insensitive.
- Updated @redocly/openapi-core to v2.51.0.

## 2.50.0

### Patch Changes

- Updated @redocly/openapi-core to v2.50.0.

## 2.49.1

### Patch Changes

- Updated @redocly/openapi-core to v2.49.1.

## 2.49.0

### Patch Changes

- Updated @redocly/openapi-core to v2.49.0.

## 2.48.0

### Patch Changes

- Updated @redocly/openapi-core to v2.48.0.

## 2.47.0

### Patch Changes

- Updated @redocly/openapi-core to v2.47.0.

## 2.46.2

### Patch Changes

- Updated @redocly/openapi-core to v2.46.2.

## 2.46.1

### Patch Changes

- Updated `@redocly/ajv` to `^8.18.3`.
- Updated @redocly/openapi-core to v2.46.1.

## 2.46.0

### Patch Changes

- Updated @redocly/openapi-core to v2.46.0.

## 2.45.0

### Patch Changes

- Updated @redocly/openapi-core to v2.45.0.

## 2.44.2

### Patch Changes

- Updated @redocly/openapi-core to v2.44.2.

## 2.44.1

### Patch Changes

- Updated @redocly/openapi-core to v2.44.1.

## 2.44.0

### Patch Changes

- Updated @redocly/openapi-core to v2.44.0.

## 2.43.3

### Patch Changes

- Fixed an issue where secrets masking did not cover encoded secrets in `har-output`.
- Updated @redocly/openapi-core to v2.43.3.

## 2.43.2

### Patch Changes

- Updated @redocly/openapi-core to v2.43.2.

## 2.43.1

### Patch Changes

- Updated @redocly/openapi-core to v2.43.1.

## 2.43.0

### Patch Changes

- Updated @redocly/openapi-core to v2.43.0.

## 2.42.0

### Patch Changes

- Updated @redocly/openapi-core to v2.42.0.

## 2.41.2

### Patch Changes

- Added support for the Arazzo spec-compliant workflow reference form `$sourceDescriptions.<name>.<workflowId>` in `dependsOn`, step `workflowId`, and success/failure action `workflowId`.

  Unresolvable workflow references fail only the affected workflow with a clear error message, and no longer abort the whole run or pass unnoticed.

- Updated @redocly/openapi-core to v2.41.2.

## 2.41.1

### Patch Changes

- Updated @redocly/openapi-core to v2.41.1.

## 2.41.0

### Patch Changes

- Fixed an issue in `respect` where the execution of parent workflow's steps didn't halt after a step that referenced another workflow had failed.
- Updated @redocly/openapi-core to v2.41.0.

## 2.40.0

### Patch Changes

- Updated @redocly/openapi-core to v2.40.0.

## 2.39.0

### Patch Changes

- Updated @redocly/openapi-core to v2.39.0.

## 2.38.0

### Patch Changes

- Updated @redocly/openapi-core to v2.38.0.

## 2.37.0

### Patch Changes

- Updated @redocly/openapi-core to v2.37.0.

## 2.36.0

### Patch Changes

- Updated @redocly/openapi-core to v2.36.0.

## 2.35.1

### Patch Changes

- Updated @redocly/openapi-core to v2.35.1.

## 2.35.0

### Patch Changes

- Updated @redocly/openapi-core to v2.35.0.

## 2.34.0

### Patch Changes

- Updated @redocly/openapi-core to v2.34.0.

## 2.33.2

### Patch Changes

- Updated @redocly/openapi-core to v2.33.2.

## 2.33.1

### Patch Changes

- Updated @redocly/openapi-core to v2.33.1.

## 2.33.0

### Patch Changes

- Fixed a remote code execution vulnerability where a crafted `$faker` expression in an Arazzo description could execute arbitrary JavaScript during Redocly Respect runs.
  Reported by Hamza Haroon (GitHub: @thegr1ffyn).
- Updated @redocly/openapi-core to v2.33.0.

## 2.32.2

### Patch Changes

- Fixed `respect` schema checks to honor `readOnly` and `writeOnly` based on context.

  **Warning:** `writeOnly` properties in responses are reported as errors.

- Updated @redocly/openapi-core to v2.32.2.

## 2.32.1

### Patch Changes

- Updated @redocly/openapi-core to v2.32.1.

## 2.32.0

### Patch Changes

- Updated @redocly/openapi-core to v2.32.0.

## 2.31.6

### Patch Changes

- Updated @redocly/openapi-core to v2.31.6.

## 2.31.5

### Patch Changes

- Updated @redocly/openapi-core to v2.31.5.

## 2.31.4

### Patch Changes

- Fixed an issue where running `respect` on multiple Arazzo files in a single invocation could surface false-positive `struct` lint errors.
- Updated @redocly/openapi-core to v2.31.4.

## 2.31.3

### Patch Changes

- Updated @redocly/openapi-core to v2.31.3.

## 2.31.2

### Patch Changes

- Updated @redocly/openapi-core to v2.31.2.

## 2.31.1

### Patch Changes

- Updated @redocly/openapi-core to v2.31.1.

## 2.31.0

### Patch Changes

- Updated @redocly/openapi-core to v2.31.0.

## 2.30.6

### Patch Changes

- Updated @redocly/openapi-core to v2.30.6.

## 2.30.5

### Patch Changes

- Fixed an issue where query-language strings (JSONPath, XPath, SPARQL, OPA) in Respect request bodies were incorrectly treated as runtime expressions.
- Updated @redocly/openapi-core to v2.30.5.

## 2.30.4

### Patch Changes

- Updated @redocly/openapi-core to v2.30.4.

## 2.30.3

### Patch Changes

- Updated `better-ajv-errors` to `v2.0.3`.
- Updated `@redocly/ajv` to `v8.18.1`
- Updated @redocly/openapi-core to v2.30.3.

## 2.30.2

### Patch Changes

- Updated @redocly/openapi-core to v2.30.2.

## 2.30.1

### Patch Changes

- Updated @redocly/openapi-core to v2.30.1.

## 2.30.0

### Patch Changes

- Updated @redocly/openapi-core to v2.30.0.

## 2.29.2

### Patch Changes

- Updated @redocly/openapi-core to v2.29.2.

## 2.29.1

### Patch Changes

- Made Respect's JSONPath criteria compliant with RFC 9535.
  **Warning:** This update may affect existing workflows. Please review your usage for compatibility.
- Updated @redocly/openapi-core to v2.29.1.

## 2.29.0

### Patch Changes

- Updated @redocly/openapi-core to v2.29.0.

## 2.28.1

### Patch Changes

- Updated @redocly/openapi-core to v2.28.1.

## 2.28.0

### Patch Changes

- Updated @redocly/openapi-core to v2.28.0.

## 2.27.1

### Patch Changes

- Updated @redocly/openapi-core to v2.27.1.

## 2.27.0

### Patch Changes

- Updated @redocly/openapi-core to v2.27.0.

## 2.26.0

### Patch Changes

- Updated @redocly/openapi-core to v2.26.0.

## 2.25.4

### Patch Changes

- Updated @redocly/openapi-core to v2.25.4.

## 2.25.3

### Patch Changes

- Handled content type wildcards in response validation to improve Respect's accuracy when matching described content types.
- Updated @redocly/openapi-core to v2.25.3.

## 2.25.2

### Patch Changes

- Updated `picomatch` dependency to `^4.0.4`.
- Updated @redocly/openapi-core to v2.25.2.

## 2.25.1

### Patch Changes

- Updated @redocly/openapi-core to v2.25.1.

## 2.25.0

### Patch Changes

- Updated @redocly/openapi-core to v2.25.0.

## 2.24.1

### Patch Changes

- Updated @redocly/openapi-core to v2.24.1.

## 2.24.0

### Minor Changes

- Added `x-allowReserved` extension for Respect.
  This extension enables the use of unencoded reserved characters in query parameter values in Arazzo workflows.

### Patch Changes

- Updated @redocly/openapi-core to v2.24.0.

## 2.23.0

### Patch Changes

- Updated @redocly/openapi-core to v2.23.0.

## 2.22.1

### Patch Changes

- Updated @redocly/openapi-core to v2.22.1.

## 2.22.0

### Patch Changes

- Updated @redocly/openapi-core to v2.22.0.

## 2.21.1

### Patch Changes

- Updated @redocly/openapi-core to v2.21.1.

## 2.21.0

### Patch Changes

- Updated @redocly/openapi-core to v2.21.0.

## 2.20.5

### Patch Changes

- Updated @redocly/openapi-core to v2.20.5.

## 2.20.4

### Patch Changes

- Updated @redocly/openapi-core to v2.20.4.

## 2.20.3

### Patch Changes

- Updated `openapi-sampler` dependency to v1.7.1.
- Updated @redocly/openapi-core to v2.20.3.

## 2.20.2

### Patch Changes

- Updated @redocly/openapi-core to v2.20.2.

## 2.20.1

### Patch Changes

- Updated `@redocly/ajv` to `v8.18.0`
- Updated @redocly/openapi-core to v2.20.1.

## 2.20.0

### Patch Changes

- Updated @redocly/openapi-core to v2.20.0.

## 2.19.2

### Patch Changes

- Updated @redocly/openapi-core to v2.19.2.

## 2.19.1

### Patch Changes

- Fixed an issue in Respect where only the last value for repeated keys in `multipart/form-data` request bodies was shown.
- Updated @redocly/openapi-core to v2.19.1.

## 2.19.0

### Patch Changes

- Resolved an issue in Respect where the response list with nested object was not correctly assigned to the output.
- Updated @redocly/openapi-core to v2.19.0.

## 2.18.2

### Patch Changes

- Updated @redocly/openapi-core to v2.18.2.

## 2.18.1

### Patch Changes

- Updated `@redocly/ajv` to v8.17.4.
- Updated @redocly/openapi-core to v2.18.1.

## 2.18.0

### Patch Changes

- Updated @redocly/openapi-core to v2.18.0.

## 2.17.0

### Minor Changes

- Added new `outputs-defined` Arazzo rule, ensuring outputs are defined before use.

### Patch Changes

- Respect can now send a null payload when an example is described in the OpenAPI schema.
- Updated @redocly/openapi-core to v2.17.0.

## 2.16.0

### Patch Changes

- Redirected bundling problems (such as lint errors and warnings) to `stderr` instead of `stdout` to avoid interfering with the bundled output.
- Updated @redocly/openapi-core to v2.16.0.

## 2.15.2

### Patch Changes

- Updated @redocly/openapi-core to v2.15.2.

## 2.15.1

### Patch Changes

- Updated @redocly/openapi-core to v2.15.1.

## 2.15.0

### Minor Changes

- Added support for runtime expressions in the `url` property of the Respect `x-operation` extension.

### Patch Changes

- Updated @redocly/openapi-core to v2.15.0.

## 2.14.9

### Patch Changes

- Updated @redocly/openapi-core to v2.14.9.

## 2.14.8

### Patch Changes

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
- Updated @redocly/openapi-core to v2.14.4.

## 2.14.3

### Patch Changes

- Updated @redocly/openapi-core to v2.14.3.

## 2.14.2

### Patch Changes

- Updated @redocly/openapi-core to v2.14.2.

## 2.14.1

### Patch Changes

- Updated @redocly/openapi-core to v2.14.1.

## 2.14.0

### Minor Changes

- Enabled tree shaking to eliminate dead code in the `@redocly/respect-core` package.

### Patch Changes

- Updated @redocly/openapi-core to v2.14.0.

## 2.13.0

### Patch Changes

- Fixed Respect's handling of runtime expressions with hyphenated keys in JSON pointers.
- Updated @redocly/openapi-core to v2.13.0.

## 2.12.7

### Patch Changes

- Updated @redocly/openapi-core to v2.12.7.

## 2.12.6

### Patch Changes

- Updated @redocly/openapi-core to v2.12.6.

## 2.12.5

### Patch Changes

- Updated @redocly/openapi-core to v2.12.5.

## 2.12.4

### Patch Changes

- Updated @redocly/openapi-core to v2.12.4.

## 2.12.3

### Patch Changes

- Updated @redocly/openapi-core to v2.12.3.

## 2.12.2

### Patch Changes

- Updated @redocly/openapi-core to v2.12.2.

## 2.12.1

### Patch Changes

- Updated `@redocly/ajv` to the `v8.17.1`.
- Updated @redocly/openapi-core to v2.12.1.

## 2.12.0

### Patch Changes

- Updated @redocly/openapi-core to v2.12.0.

## 2.11.1

### Patch Changes

- Updated @redocly/openapi-core to v2.11.1.

## 2.11.0

### Patch Changes

- Updated @redocly/openapi-core to v2.11.0.

## 2.10.0

### Patch Changes

- Fixed a bug where workflows triggered by `onFailure` actions with retries were shown with inaccurate results in the overall report.
- Updated @redocly/openapi-core to v2.10.0.

## 2.9.0

### Minor Changes

- Added support for `schemeName` in `x-security` at the workflow level (Arazzo). Added new lint rules: `arazzo/no-x-security-both-scheme-and-scheme-name` and `arazzo/x-security-scheme-name-link`. Updated core configs to include new rules.

### Patch Changes

- Updated @redocly/openapi-core to v2.9.0.

## 2.8.0

### Patch Changes

- Fixed an issue where verbose logs were incorrectly shown in some conditions for failed network requests.
- Updated @redocly/openapi-core to v2.8.0.

## 2.7.1

### Patch Changes

- Updated @redocly/openapi-core to v2.7.1.

## 2.7.0

### Patch Changes

- Updated @redocly/openapi-core to v2.7.0.

## 2.6.0

### Patch Changes

- Updated @redocly/openapi-core to v2.6.0.

## 2.5.1

### Patch Changes

- Updated @redocly/openapi-core to v2.5.1.

## 2.5.0

### Minor Changes

- Added response size to the `Respect` terminal and JSON file outputs.

### Patch Changes

- Updated @redocly/openapi-core to v2.5.0.

## 2.4.0

### Minor Changes

- Added the `no-secrets-masking` option to the respect command, allowing raw (unmasked) output to be generated.

### Patch Changes

- Updated @redocly/openapi-core to v2.4.0.

## 2.3.1

### Patch Changes

- Fixed an issue where JSONPath-based success criteria did not support property names with hyphens in `Respect`.
- Updated @redocly/openapi-core to v2.3.1.

## 2.3.0

### Patch Changes

- Updated @redocly/openapi-core to v2.3.0.

## 2.2.3

### Patch Changes

- Fixed an issue where the Respect workflow separator did not render correctly in GitHub CI environments.
- Updated @redocly/openapi-core to v2.2.3.

## 2.2.2

### Patch Changes

- Updated @redocly/openapi-core to v2.2.2.

## 2.2.1

### Patch Changes

- Updated @redocly/openapi-core to v2.2.1.

## 2.2.0

### Minor Changes

- Adjusted the calculation of Respect's workflow-level `totalTimeMs` to sum the network request times of all steps.

### Patch Changes

- Updated @redocly/openapi-core to v2.2.0.

## 2.1.5

### Patch Changes

- Improved the message format for Respect's `status code check`.
- Fixed handling of input parameters when invoking step target workflows in Respect.
- Updated @redocly/openapi-core to v2.1.5.

## 2.1.4

### Patch Changes

- Updated @redocly/openapi-core to v2.1.4.

## 2.1.3

### Patch Changes

- Updated @redocly/openapi-core to v2.1.3.

## 2.1.2

### Patch Changes

- Updated @redocly/openapi-core to v2.1.2.

## 2.1.1

### Patch Changes

- Updated @redocly/openapi-core to v2.1.1.

## 2.1.0

### Patch Changes

- Improved error reporting and handling for Digest authentication failures in Respect. Now users receive clearer feedback when required headers or status codes are missing.
- Updated @redocly/openapi-core to v2.1.0.

## 2.0.8

### Patch Changes

- Updated @redocly/openapi-core to v2.0.8.

## 2.0.7

### Patch Changes

- Improved Respect verbose logs to display response headers.
- Updated @redocly/openapi-core to v2.0.7.

## 2.0.6

### Patch Changes

- Updated the `retryAfter` property in Respect to use seconds (instead of milliseconds) for consistency with the Arazzo specification.
- Updated @redocly/openapi-core to v2.0.6.

## 2.0.5

### Patch Changes

- Updated the exported `run` function in `Respect` to utilize the `maxSteps` count logic.
- Updated @redocly/openapi-core to v2.0.5.

## 2.0.4

### Patch Changes

- Ensure `externalRefResolver` option is correctly passed to nested workflow contexts.
- Updated @redocly/openapi-core to v2.0.4.

## 2.0.3

### Patch Changes

- Fixed type definitions for Respect `input` and `server` options to support both string and string[] values.
- Fixed binary response data in `Respect` results by properly encoding it as base64.
- Updated @redocly/openapi-core to v2.0.3.

## 2.0.2

### Patch Changes

- Made `executionTimeout` parameter optional in the `run` function exported from `respect-core`.
- Updated @redocly/openapi-core to v2.0.2.

## 2.0.1

### Patch Changes

- Fixed an issue where multipart form-data parameters were not properly resolved and evaluated before sending requests.
- Updated @redocly/openapi-core to v2.0.1.

## 2.0.0

### Major Changes

- Removed support for the legacy Redocly API Registry in favor of the new Reunite platform.
  Reunite provides improved API management capabilities and better integration with Redocly's tooling ecosystem.
  Migrated the `login` and `push` commands to work exclusively with Reunite.
  Removed the `preview-docs` command as part of platform modernization.
  Use the `preview` command instead.
- Migrated the codebase to ES Modules from CommonJS, bringing improved code organization and better support for modern JavaScript features.
  Update to Node.js version 20.19.0+, 22.12.0+, or 23+.

### Minor Changes

- Added `x-security` extension for Respect that enables secure handling of authentication in Arazzo workflows.
  Use this extension to:

  - Define security schemes at the step level using either predefined schemes or inline definitions
  - Pass values of secrets (passwords, tokens, API keys)
  - Support multiple authentication types including API Key (query, header, or cookie), Basic Authentication, Bearer Token, Digest Authentication, OAuth2, and OpenID Connect
  - Automatically transform security parameters into appropriate HTTP headers or query parameters

- Implemented automatic masking of sensitive fields (such as tokens and passwords) in response bodies to enhance security and prevent accidental exposure of secrets in logs and outputs.
- Added new CLI options for the `respect` command to improve test execution control.

### Patch Changes

- Refactored `@redocly/respect-core` to eliminate Node.js-specific dependencies, improving cross-platform compatibility.
- Resolved an issue where `dotenv@16.6.0` injected an unintended message into the output.
- Improved Respect's error handling when server URLs are missing from both OpenAPI descriptions and CLI options.
- Updated @redocly/openapi-core to v2.0.0.

## 2.0.0-next.10

### Patch Changes

- Updated @redocly/openapi-core to v2.0.0-next.10.

## 2.0.0-next.9

### Patch Changes

- Refactored `@redocly/respect-core` to eliminate Node.js-specific dependencies, improving cross-platform compatibility.
- Updated @redocly/openapi-core to v2.0.0-next.9.

## 2.0.0-next.8

### Patch Changes

- Updated @redocly/openapi-core to v2.0.0-next.8.

## 2.0.0-next.7

### Patch Changes

- Updated @redocly/openapi-core to v2.0.0-next.7.

## 2.0.0-next.6

### Patch Changes

- Updated @redocly/openapi-core to v2.0.0-next.6.

## 2.0.0-next.5

### Patch Changes

- Updated @redocly/openapi-core to v2.0.0-next.5.

## 2.0.0-next.4

### Patch Changes

- Updated @redocly/openapi-core to v2.0.0-next.4.

## 2.0.0-next.3

### Patch Changes

- Updated @redocly/openapi-core to v2.0.0-next.3.

## 2.0.0-next.2

### Patch Changes

- Resolved an issue where `dotenv@16.6.0` injected an unintended message into the output.
- Updated @redocly/openapi-core to v2.0.0-next.2.

## 2.0.0-next.1

### Minor Changes

- Implemented automatic masking of sensitive fields (such as tokens and passwords) in response bodies to enhance security and prevent accidental exposure of secrets in logs and outputs.

### Patch Changes

- Updated @redocly/openapi-core to v2.0.0-next.1.

## 2.0.0-next.0

### Major Changes

- Removed support for the legacy Redocly API Registry in favor of the new Reunite platform.
  Reunite provides improved API management capabilities and better integration with Redocly's tooling ecosystem.
  Migrated the `login` and `push` commands to work exclusively with Reunite.
  Removed the `preview-docs` command as part of platform modernization.
  Use the `preview` command instead.
- Migrated the codebase to ES Modules from CommonJS, bringing improved code organization and better support for modern JavaScript features.
  Update to Node.js version 20.19.0+, 22.12.0+, or 23+.

### Minor Changes

- Added `x-security` extension for Respect that enables secure handling of authentication in Arazzo workflows.
  Use this extension to:

  - Define security schemes at the step level using either predefined schemes or inline definitions
  - Pass values of secrets (passwords, tokens, API keys)
  - Support multiple authentication types including API Key (query, header, or cookie), Basic Authentication, Bearer Token, Digest Authentication, OAuth2, and OpenID Connect
  - Automatically transform security parameters into appropriate HTTP headers or query parameters

- Added new CLI options for the `respect` command to improve test execution control.

### Patch Changes

- Improved Respect's error handling when server URLs are missing from both OpenAPI descriptions and CLI options.
- Updated @redocly/openapi-core to v2.0.0-next.0.

## 1.34.2

### Patch Changes

- Updated @redocly/openapi-core to v1.34.2.

## 1.34.1

### Patch Changes

- Improved OpenTelemetry data serialization.
- Updated @redocly/openapi-core to v1.34.1.

## 1.34.0

### Minor Changes

- Added global execution timeout timer to `respect` command execution to prevent infinite test runs. You can configure this timer using the `RESPECT_TIMEOUT` environment variable (defaults to 1 hour).

### Patch Changes

- Updated @redocly/openapi-core to v1.34.0.

## 1.33.1

### Patch Changes

- Fixed `generate-arazzo` command to properly handle output file paths. The `output-file` parameter must have a value when provided.
- Updated @redocly/openapi-core to v1.33.1.

## 1.33.0

### Minor Changes

- Added support for generating workflows from OpenAPI operations without operationIds. The `generate-arazzo` command now automatically generates operationPaths using the URL pattern: `{$sourceDescriptions.<name>.url}#/paths/<path>/<method>`.

### Patch Changes

- Updated @redocly/openapi-core to v1.33.0.

## 1.32.2

### Patch Changes

- Fixed step execution to respect severity levels when handling step failures. Previously, steps would always break workflow execution on failure when onFailure is omitted, but now they properly consider the configured severity level (e.g., `warn` | `off` severity allows subsequent steps to execute).
- Updated @redocly/openapi-core to v1.32.2.

## 1.32.1

### Patch Changes

- Added support for `basic`, `bearer`, and `apiKey` security schemes in workflow generation with `generate-arazzo` command.
- Updated @redocly/openapi-core to v1.32.1.

## 1.32.0

### Patch Changes

- Fixed an issue where JSON logs did not properly capture data from nested external workflows.
- Updated @redocly/openapi-core to v1.32.0.

## 1.31.3

### Patch Changes

- Updated @redocly/openapi-core to v1.31.3.

## 1.31.2

### Patch Changes

- Fixed `sourceDescription` name generation in `generate-arazzo` command when using OpenAPI files that contain multiple periods "." in their filenames.
- Updated @redocly/openapi-core to v1.31.2.

## 1.31.1

### Patch Changes

- Updated @redocly/openapi-core to v1.31.1.

## 1.31.0

### Minor Changes

- Added the `generate-arazzo` command to scaffold Arazzo description templates out of OpenAPI descriptions.
- Added the `respect` command to test APIs against Arazzo description files.

### Patch Changes

- Updated @redocly/openapi-core to v1.31.0.

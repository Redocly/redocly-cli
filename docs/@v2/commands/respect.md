---
seo:
  title: Redocly CLI respect command
  description: Execute API tests described in an Arazzo description and validate responses against your OpenAPI description.
slug:
  - /docs/cli/commands/respect
  - /docs/respect/commands/respect
seo:
  title: respect command in Redocly CLI v2
  description: Execute API tests described in an Arazzo description with the Redocly CLI respect command.
---

# `respect`

## Introduction

Use this command to execute API tests described in an Arazzo description.

{% admonition type="warning" name="Important" %}
The `respect` command supports Arazzo 1.0.1 descriptions.
Of the features added in Arazzo 1.1.0, it supports only these:

- The `parameters` field of success and failure actions.
  When an action references a workflow with `workflowId`, `respect` passes the action's parameters to that workflow as inputs.
- The [`querystring` parameter location](#parameters-with-in-querystring).
- [Selector Objects](#selector-objects) with a `jsonpath` or `jsonpointer` type.
- The `rfc9535` version of a [`jsonpath` criterion](#jsonpath-criteria).

AsyncAPI source descriptions are not supported either; if you need them, upvote or open an issue in the [Redocly CLI repository](https://github.com/Redocly/redocly-cli/issues).
{% /admonition %}

## Usage

```sh
npx @redocly/cli@latest respect <your-test-file | multiple files | files bash query> [-w | --workflow] [-s | --skip] [-v | --verbose] [-i | --input] [-S | --server] [-H | --har-output] [-J | --json-output] [--max-steps] [--max-fetch-timeout] [--execution-timeout] [--mtls] [--severity] [--no-secrets-masking] [--coverage] [--allow-additional-properties]
```

## Options

{% table %}

- Option {% width="20%" %}
- Type {% width="15%" %}
- Description

---

- -w, --workflow
- [string]
- Workflow names from the test file to run.
  For example, the following command runs "first-flow" and "second-flow" workflows from the `test-file.yaml` Arazzo description:

  `npx @redocly/cli@latest respect test-file.yaml --workflow first-flow second-flow`

  {% admonition type="warning" %}
  The `--workflow` option can't be used with `--skip`.
  {% /admonition %}

---

- -s, --skip
- [string]
- Workflow names from the test file to skip.
  For example, the following command skips the "first-flow" workflow from the `test-file.yaml` Arazzo description:

  `npx @redocly/cli@latest respect test-file.yaml --skip first-flow`

  {% admonition type="warning" name="Warning" %}
  The `--skip` option can't be used with `--workflow`.
  {% /admonition %}

---

- -v, --verbose
- boolean
- Runs the command in verbose mode to help with troubleshooting issues.
  For example, the following command runs all workflows from the `test-file.yaml` Arazzo description in verbose mode:

  `npx @redocly/cli@latest respect test-file.yaml --verbose`

---

- --har-output
- string
- Path for the `har` file for saving logs.
  For example, the following command runs all workflows from the `test-file.yaml` Arazzo description and saves the logs to the `logs.har` file:

  `npx @redocly/cli@latest respect test-file.yaml --har-output='logs.har'`

---

- --json-output
- string
- Path for the JSON file for saving logs.
  The logs include the inputs and outputs of each workflow run, and the outputs of each step that sends a request and defines `outputs`.
  For a step that calls a workflow, the logs show the outputs of the called workflow.
  The `env` input is left out, because environment variables can hold secrets.
  For example, the following command runs all workflows from the `test-file.yaml` Arazzo description and saves the logs to the `logs.json` file:

  `npx @redocly/cli@latest respect test-file.yaml --json-output='logs.json'`

---

- --input
- string
- Input parameters with values that are mapped to the workflow inputs description.
  Before a workflow runs, `respect` checks its inputs against the workflow's `inputs` schema.
  Input values are checked against the same formats as `SCHEMA_CHECK`.
  Inputs that don't match the schema produce a warning, and the workflow still runs with the inputs as given.
  The `env` input gets the environment variables that its schema names in `properties` or `patternProperties`.
  If the schema names no variables, `env` is an ordinary input.

  For example, the following command maps the "userEmail" and "userPassword" inputs and values to all workflows in the `test.yaml` Arazzo description:

  `npx @redocly/cli@latest respect test.yaml --input userEmail=name@redocly.com --input userPassword=12345`

  You can also use an environment variable to set the input, as in the following example:

  `REDOCLY_CLI_RESPECT_INPUT='userEmail=name@redocly.com,userPassword=12345' npm run cli respect test.yaml`

  You can also include nested values.
  The following example command maps the `nestedKey` input and its value to all workflows in the `test-file.yaml` Arazzo description:

  `npx @redocly/cli@latest respect test-file.yaml --input '{"key": "value", "nested": {"nestedKey": "nestedValue"}}'`

  You can also use an environment variable to set the input, as in the following example:

  `REDOCLY_CLI_RESPECT_INPUT='{"key":"value","nested":{"nestedKey":"nestedValue"}}' npx @redocly/cli@latest respect test-file.yaml`

---

- --server
- string
- Server overrides for the `sourceDescriptions` object.
  For example, the following command runs all workflows from the `test-file.yaml` Arazzo description.
  Instead of the servers listed in the API description, it uses the specified servers:

  `npx @redocly/cli@latest respect test-file.yaml --server sourceDescriptionName1=https://test.com --server sourceDescriptionName2=https://test2.com`

  You can also pass multiple server overrides as an environment variable by separating them with commas, as in the following example:

  `REDOCLY_CLI_RESPECT_SERVER="sourceDescriptionName1=https://test.com,sourceDescriptionName2=https://test2.com"`

  Instead of a name, you can use the location of an API description: its URL, or its path from the working directory.
  The override then applies to that API description in every Arazzo file of the run, whatever name the file gives it:

  `npx @redocly/cli@latest respect test-file.yaml --server apis/openapi.yaml=https://test.com`

  When both the location and the name of an API description match, the location wins.

  A step can call a workflow from another Arazzo file, and that file has its own source description names.
  If neither the name nor the location of its API description matches an override, Respect sends the requests to the server from the API description.
  After the run, Respect prints a warning for each override that matches no API description.

  For a URL that contains `=` or `,`, use a JSON object:

  `npx @redocly/cli@latest respect test-file.yaml --server '{"https://example.com/openapi.yaml?version=1": "https://test.com"}'`

---

- --mtls
- [string]
- Client certificates for mutual TLS, as a JSON object with a hostname or an origin as the key:

  `npx @redocly/cli@latest respect test-file.yaml --mtls '{"https://localhost:3443": {"clientCert": "./client.crt", "clientKey": "./client.key"}}'`

  See [Use mTLS](https://redocly.com/docs/respect/guides/mtls-cli) for more details.

---

- --severity
- string
- Severity of the check.
  Customize the severity level of validation checks for status codes, schemas, content types, and response headers.
  Setting the severity level is useful when:
  - You're actively developing your API and want to temporarily relax validation.
  - You're testing new API behavior that doesn't match the current schema.
  - You've encountered known issues that shouldn't block test execution.
  - You want to treat certain validation failures as warnings instead of errors.

  The following checks can be configured:
  - `STATUS_CODE_CHECK`: Verifies if the status code returned with API responses matches the statuses described in the provided OpenAPI description.
  - `SCHEMA_CHECK`: Verifies if the response body schema matches what is defined in the provided OpenAPI description.
    The check also fails when the response has a property that the schema does not describe, unless the schema allows it with `additionalProperties` or `unevaluatedProperties`.
    To accept such properties, use the `--allow-additional-properties` option.
    For an OpenAPI 3.0 description, the check reads the schemas as JSON Schema draft 4, as the lint rules do.
    Respect also validates the `format` keyword, with the same formats as the lint rules:

    - date and time: `date`, `time`, `date-time`, `iso-time`, `iso-date-time`, `duration`
    - URIs and URLs: `uri`, `uri-reference`, `uri-template`, `url`
    - email and network addresses: `email`, `hostname`, `ipv4`, `ipv6`
    - JSON Pointers: `json-pointer`, `json-pointer-uri-fragment`, `relative-json-pointer`
    - integers: `int32`, `int64`
    - other strings: `byte`, `regex`, `uuid`

    `float`, `double`, `password` and `binary` accept any value, and formats that are not in this list are ignored.
    A binary response body, such as an image, is checked as a string of octets: it matches `type: string`, and `maxLength` limits its size in bytes.
    The `url` format accepts any URL with a host, so a URL on `localhost` or a private host is valid.
    In OpenAPI 3.1 and 3.2, JSON Schema treats `format` as an annotation by default, so this check is stricter than plain JSON Schema validation.

  - `SUCCESS_CRITERIA_CHECK`: Verifies if the success criteria defined in the provided Arazzo description has been met.
  - `CONTENT_TYPE_CHECK`: Verifies if the `Content-Type` matches what is defined in the provided OpenAPI description.
    The check ignores media type parameters, such as `charset`, so an `application/json` response matches the `application/json; charset=utf-8` media type of the description.
  - `RESPONSE_HEADER_CHECK`: Verifies if the response includes the headers marked as `required` in the provided OpenAPI description.
    It also verifies if each described header in the response matches its schema.
    A header described as an array is read as a comma-separated list, as the `simple` style serializes it.
    Header values are checked against the same formats as `SCHEMA_CHECK`, for example `format: uuid` on an `X-Request-ID` header.
    Headers described as objects or with `content` are checked for presence only.

  The following severity values are available:
  - `error`: Validation failures cause the workflow to fail.
  - `warn`: Validation failures appear as warnings but don't fail the workflow.
  - `off`: Validation checks still run, but their results are ignored.

  {% admonition type="info" %}
  Setting the severity of a check to `off` doesn't prevent the check from running.
  It only stops the check's results from affecting the workflow outcome.
  {% /admonition %}

  For example, the following command sets status code errors to the warning severity level:

  `npx @redocly/cli respect test-file.yaml --severity='{"STATUS_CODE_CHECK":"warn"}'`

---

- --max-steps
- number
- Maximum number of steps to run (default: 2000).
  A step that calls a workflow counts too, and so does every step of that workflow.
  The limit also ends a run in which workflows call each other without end.

  For example, the following command sets the maximum number of steps to 50:

  `npx @redocly/cli@latest respect test-file.yaml --max-steps=50`

  You can also pass the maximum number of steps as an environment variable, as in the following example:

  `REDOCLY_CLI_RESPECT_MAX_STEPS=50 npx @redocly/cli@latest respect test-file.yaml`

---

- --max-fetch-timeout
- number
- Maximum time to wait for API response per request in milliseconds (default: 40 seconds).
  For example, the following command sets the maximum fetch timeout to 60 seconds:

  `npx @redocly/cli@latest respect test-file.yaml --max-fetch-timeout=60000`

  You can also pass the maximum time to wait as an environment variable, as in the following example:

  `REDOCLY_CLI_RESPECT_MAX_FETCH_TIMEOUT=60000 npx @redocly/cli@latest respect test-file.yaml`

---

- --execution-timeout
- number
- Maximum time to wait for the Respect execution in milliseconds (default: 1 hour).
  For example, the following command sets the execution timeout to 30 minutes:

  `npx @redocly/cli@latest respect test-file.yaml --execution-timeout=1800000`

  You can also pass the maximum time to wait as an environment variable, as in the following example:

  `REDOCLY_CLI_RESPECT_EXECUTION_TIMEOUT=1800000 npx @redocly/cli@latest respect test-file.yaml`

---

- --no-secrets-masking
- boolean
- Disables masking of secrets in the output.
  By default, `respect` masks sensitive information with `********` in both terminal logs and file outputs.
  Sensitive information includes values described with `format: password`, and tokens, API keys, and authentication headers from `x-security`.
  It also includes the credentials and tokens of an OAuth2 token request.

  When this flag is set to `true`, the raw (unmasked) data shows in all outputs.

  For example, the following command disables sensitive output masking:

  `npx @redocly/cli@latest respect test-file.yaml --no-secrets-masking`

---

- --coverage
- boolean
- Displays the [API coverage](#api-coverage) after the run: how much of each OpenAPI source description the executed steps covered.
  For example, the following command runs all workflows from the `test-file.yaml` Arazzo description and displays the coverage of its OpenAPI source descriptions:

  `npx @redocly/cli@latest respect test-file.yaml --coverage`

  Add `--verbose` to see the coverage of every operation, and what no step covered in it:

  `npx @redocly/cli@latest respect test-file.yaml --coverage --verbose`

---

- --allow-additional-properties
- boolean
- Accepts response properties that the schema does not describe.
  By default, `SCHEMA_CHECK` accepts only the properties that the schema describes, as the [`no-invalid-media-type-examples`](../rules/oas/no-invalid-media-type-examples.md) rule does by default.
  A failure means that the API returns properties that its description doesn't list.
  A schema that sets `additionalProperties` or `unevaluatedProperties` keeps its own setting.

  With this option, the check follows the JSON Schema default and accepts such properties.
  A schema that sets `additionalProperties: false` or `unevaluatedProperties: false` rejects them with or without the option.
  The option applies to every workflow of the run.

  For example, the following command accepts response properties that the schema doesn't describe:

  `npx @redocly/cli@latest respect test-file.yaml --allow-additional-properties`

  You can also set the option with an environment variable, as in the following example:

  `REDOCLY_CLI_RESPECT_ALLOW_ADDITIONAL_PROPERTIES=true npx @redocly/cli@latest respect test-file.yaml`

{% /table %}

## Request data from the API description

A step that calls an operation doesn't have to list its parameters or request body.
When the step leaves them out, `respect` takes them from the OpenAPI description:

- Without `parameters`, the step sends the operation's required parameters, including the ones defined on the path.
- Without `requestBody`, the step sends a body for the first media type of the operation's request body.

Each value comes from the `example` field, or from the first entry in `examples` (its `value` or, in OpenAPI 3.2, its `dataValue`).
Without an example, `respect` generates a value from the schema.

For example, if the `orderId` path parameter of `getOrderById` has the example `ord_01h1s5z6vf2mm1mz3hevnn9va7`, the following step sends `GET /orders/ord_01h1s5z6vf2mm1mz3hevnn9va7`:

```yaml
steps:
  - stepId: get-order
    operationId: getOrderById
```

{% admonition type="warning" %}
A step that lists any `parameters` takes no parameters from the description.
List every required parameter in that step.
{% /admonition %}

## Path parameter values

`respect` percent-encodes a path parameter value, so `seasonal/iced tea` goes out as `seasonal%2Ficed%20tea`.
A parameter with `allowReserved: true` in the OpenAPI description keeps its reserved characters, such as `:`, except `/`, `?`, and `#`.
`x-allowReserved` on the parameter in the Arazzo description overrides the value from the OpenAPI description.
`respect` sends a value that fills a server variable or the URL of an `x-operation` as written.

## Parameters with `in: querystring`

A parameter with `in: querystring` sets the whole query string of the request.
It needs an Arazzo 1.1.0 description.
Its value must be a string, and a request cannot combine it with `query` parameters or with another `querystring` parameter.

```yaml
steps:
  - stepId: list-menu-items
    operationId: listMenuItems
    parameters:
      - in: querystring
        name: filters
        value: search={$inputs.search}&limit=5
```

`respect` sends the value as written, except for `#`, which it percent-encodes.
If the OpenAPI description declares a media type other than `application/x-www-form-urlencoded` for the parameter, `respect` percent-encodes the whole value.

A step without `parameters` takes a required `querystring` parameter from the OpenAPI description.
The value comes from the examples of the parameter, then from the examples or the schema of its media type.
For `application/x-www-form-urlencoded`, an array property repeats its name for each item, and an object is sent as JSON.
A request body in `application/x-www-form-urlencoded` follows the same rule.
`respect` does not apply the `encoding` field of a media type, for a `querystring` parameter or for a request body.

The parameters that a workflow or a step sets take priority.
`respect` does not take a `querystring` parameter from the OpenAPI description when the workflow or the step sets `query` or `querystring` parameters.
It does not take `query` parameters from the OpenAPI description when the workflow or the step sets a `querystring` parameter.

## Selector Objects

A Selector Object picks a value from structured data, such as a response body.
`respect` evaluates a Selector Object in these places:

- step and workflow `outputs`
- the `value` of a parameter of a workflow, a step, or a success or failure action
- a request body `payload`
- the `value` of a replacement

A Selector Object in `outputs` needs an Arazzo 1.1.0 description.
The other places accept a Selector Object in an Arazzo 1.0.1 description too.
The `context` is a runtime expression that gives the data, and the `selector` picks a value from that data.

```yaml
steps:
  - stepId: list-menu-items
    operationId: listMenuItems
    outputs:
      menu: $response.body
      dessertIds:
        context: $response.body
        selector: $.items[?(@.category == "dessert")].id
        type: jsonpath
      pageLimit:
        context: $response.body
        selector: /page/limit
        type: jsonpointer
  - stepId: get-menu-item-photo
    operationId: getMenuItemPhoto
    parameters:
      - in: path
        name: menuItemId
        value:
          context: $steps.list-menu-items.outputs.menu
          selector: $.items[0].id
          type: jsonpath
```

`respect` supports the `jsonpath` selector type, as defined in RFC 9535, and the `jsonpointer` selector type.
A step with a selector of another type or version fails.

- A `jsonpointer` selector gives the value at the pointer.
  The pointer is empty or starts with `/`.
- A `jsonpath` selector that consists only of names and indexes, such as `$.items[0].id`, gives the value it selects.
- Any other `jsonpath` selector, such as one with a filter, a wildcard, or a slice, gives the list of the values it selects.
  The result is a list also when the selector selects one value or none.
  Read an item of that list with a JSON Pointer, as in `$steps.list-menu-items.outputs.dessertIds#/0`.

The step fails when a `jsonpointer` selector, or a `jsonpath` selector of names and indexes, selects no value.

A selector reads the keys of its `context` as they are, so with `context: $response.body` the selector `$['special-note']` selects the `special-note` key.
An output that a runtime expression saves, such as `menu: $response.body`, has the hyphens in its keys replaced with underscores.
A selector on that output reads the same key as `$.special_note`, and a `jsonpath` success criterion reads it as `@.special_note`, as in `$[?(@.special_note == "no-sugar")]`.

A `jsonpath` selector can embed runtime expressions in curly braces, for example `$.items[?(@.category == "{$inputs.category}")].id`.
Inside a quoted string, `respect` inserts the text of the value.
Outside a quoted string, as in `$.items[?(@.category == {$inputs.category})].id`, it inserts a string value together with its quotes.

A Selector Object has a `context`, a `selector`, and a `type` of `jsonpath`, `xpath`, or `jsonpointer`.
`respect` reads every object with these fields as a Selector Object.
A request body cannot send such an object as a literal value.

## JSONPath criteria

A criterion with `type: jsonpath` passes when its `condition` selects at least one value from its `context`.

- A condition that starts with a member name, such as `$.items[?(@.category == "dessert")]`, queries the `context` value, the same way as a [Selector Object](#selector-objects).
- Any other condition queries a list that holds the `context` value as its only item, so a filter tests the value itself.
  With `context: $response.body`, the condition `$[?(@.status == 401)]` passes when the response body is an object with that status.

```yaml
steps:
  - stepId: list-menu-items
    operationId: listMenuItems
    successCriteria:
      - context: $response.body
        condition: $.items[?(@.category == "dessert")]
        type: jsonpath
    outputs:
      dessertIds:
        context: $response.body
        selector: $.items[?(@.category == "dessert")].id
        type: jsonpath
```

The second form is specific to `respect`: in RFC 9535, the root `$` is the `context` value.
When the `context` is a list, a criterion filters its items with `$[*][?(@.category == "dessert")]`, and a selector filters them with `$[?(@.category == "dessert")]`.

To query the `context` value with every condition, set the `rfc9535` version in the criterion type.
The criterion then uses the same query as a Selector Object, also when the `context` is a list.
It needs an Arazzo 1.1.0 description.

```yaml
successCriteria:
  - context: $response.body#/items
    condition: $[?(@.category == "dessert")]
    type:
      type: jsonpath
      version: rfc9535
```

With this version, a filter such as `$[?(@.status == 401)]` tests the member values of an object `context`, not the object itself.

## API coverage

{% admonition type="warning" name="Experimental" %}
The `--coverage` option is experimental.
Its output and the coverage data in the JSON logs may change in future releases.
{% /admonition %}

The checks tell you whether the API responded as described to the requests your workflows sent.
Coverage tells you how much of the API description those requests reached.
Use it to find the operations, parameters, and responses that no workflow tests yet.
Respect measures coverage the same way test runners measure code coverage.
Each documented item is either covered by at least one step or missing.
The [How Respect measures API coverage](../guides/respect-api-coverage.md) guide follows a small example number by number.

With `--coverage`, the command prints the coverage of every OpenAPI source description of every Arazzo file after the summary.
For each category, a line displays a bar, the percentage, and the number of covered items out of the documented ones.
A category without documented items displays `n/a`.
The following output comes from a run of two Arazzo files, `menu.arazzo.yaml` and `menu-errors.arazzo.yaml`:

```bash
API coverage of cafe-menu (menu.arazzo.yaml)
  operations         ██████░░░░░░░░░░░░░░   33%     1/3
  parameters         █████░░░░░░░░░░░░░░░   25%     1/4
  schema properties  █████░░░░░░░░░░░░░░░   29%    5/17
  response codes     ████░░░░░░░░░░░░░░░░   20%     1/5

API coverage of cafe-orders (menu.arazzo.yaml)
  operations         ░░░░░░░░░░░░░░░░░░░░    0%     0/3
  parameters         ░░░░░░░░░░░░░░░░░░░░    0%     0/2
  schema properties  ░░░░░░░░░░░░░░░░░░░░    0%    0/16
  response codes     ░░░░░░░░░░░░░░░░░░░░    0%     0/4

API coverage of menu-api (menu-errors.arazzo.yaml)
  operations         █████████████░░░░░░░   66%     2/3
  parameters         ██████████░░░░░░░░░░   50%     2/4
  schema properties  █████████░░░░░░░░░░░   47%    8/17
  response codes     ████████░░░░░░░░░░░░   40%     2/5

API coverage of cafe-menu.yaml (All files)
  operations         █████████████░░░░░░░   66%      2/3
  parameters         ██████████░░░░░░░░░░   50%      2/4
  schema properties  ███████████████░░░░░   76%    13/17
  response codes     ████████████░░░░░░░░   60%      3/5

API coverage of cafe-orders.yaml (All files)
  operations         ░░░░░░░░░░░░░░░░░░░░    0%     0/3
  parameters         ░░░░░░░░░░░░░░░░░░░░    0%     0/2
  schema properties  ░░░░░░░░░░░░░░░░░░░░    0%    0/16
  response codes     ░░░░░░░░░░░░░░░░░░░░    0%     0/4

  Run with --verbose to see what is not covered in every operation.
```

The following table lists the items that each category counts, and when a step covers an item:

The following table lists the items that each category counts, and when a step covers an item:

| Category          | Documented items                                                                                                               | Covered when                                                                         |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| Operations        | Every operation under `paths` of the description.                                                                              | A step called the operation and received a response.                                 |
| Parameters        | Every path, query, querystring, and header parameter of an operation.                                                          | A step sent the parameter.                                                           |
| Schema properties | Every property reachable from the JSON request and response body schemas, and every field of a form or multipart request body. | A step sent the property in a request body or received it in a JSON response.        |
| Response codes    | Every response of an operation.                                                                                                | A step received the status. Status ranges such as `4XX` and `default` count as well. |

Every item belongs to an operation, and the number of a category is the sum of the items of all operations:

- A parameter, a response, or a schema that several operations share counts once for each of them.
  A schema that several bodies of an operation share counts once for each body.
- An item is covered only by a step that calls its operation.
  A `404` response of `GET /orders/{orderId}` does not cover the `404` response of `DELETE /orders/{orderId}`.
- An item is covered once, no matter how many steps reach it.
- Every item of an operation that no step called is not covered.
- The percentage is the number of covered items divided by the number of documented ones, rounded down.

For example, `/orders/{orderId}` defines the `orderId` parameter for the whole path, its `GET` operation adds `fields`, and its `DELETE` operation adds `force`.
That is four parameters: `orderId` and `fields` for `GET`, and `orderId` and `force` for `DELETE`.
A step that calls `GET` with `orderId` and `fields` covers two of the four.

A heading names an OpenAPI source description and, in parentheses, the Arazzo file that uses it.
When a step calls a workflow from another Arazzo file, Respect measures the OpenAPI source descriptions of that file too.
When you run several files, the `All files` blocks measure each API description once for all the files that use it.
The requests of different files add up there.

With `--verbose`, the command also prints a table for every API description.
The table has a row for every operation.
For its parameters, response codes, and schema properties, the row gives the number of covered items out of the documented ones.
A dash means that the operation documents no items of that kind.
The last row has the totals of the API description.

The `Not covered` column lists what no step covered in the operation, one line for each topic:

- `query parameters`, and the same for `path`, `header`, and `querystring` parameters.
- `response codes`, for the response codes that no step received.
- `request body`, for the properties of the request body that no step sent.
- A response code and `body`, such as `201 body`, for the properties that a received response did not have.

The table does not list the properties of a response that no step received, because the response itself is in `response codes`.
An operation that no step called has `not called` in the column.

In a property, `[]` stands for the items of a list.
For example, `items[].id` is the `id` of every item of `items`.
A property that starts with `[]`, such as `[].id`, belongs to the items of a body that is a list.

A list names at most ten items and then gives the number of the others, for example `and 12 more`.
The JSON logs have all of them.
The table is as wide as the terminal, or 120 characters when the output is not a terminal.
A path or a list that does not fit its column continues on the next line.

The following table is the verbose output for `menu-api`:

```bash
Operations of menu-api               Parameters  Response codes  Schema properties  Not covered
---------------------------------------------------------------------------------------------------------------
GET  /menu                                  1/2             1/2               4/10  query parameters: search
                                                                                    response codes: 200
                                                                                    400 body: details
POST /menu                                    -             0/1                0/2  not called
GET  /menu-item-images/{menuItemId}         1/2             1/2                4/5  query parameters: photoSize
                                                                                    response codes: 200
                                                                                    404 body: details
---------------------------------------------------------------------------------------------------------------
All operations                              2/4             2/5               8/17  2 of 3 operations called
```

Keep the following in mind when you read the numbers:

- A step covers an operation when it sends the request and receives a response, even when its checks fail.
- Respect measures only the workflows that ran, so the `--workflow` and `--skip` options change the coverage.
- A step with `x-operation` calls a URL instead of a described operation, so it covers nothing.
- Respect doesn't count cookie parameters.
  It doesn't count header parameters named `Accept`, `Content-Type`, and `Authorization` either, because OpenAPI ignores their definitions.
- Respect doesn't count the operations under `webhooks` and `callbacks`, because the API sends those requests.
  It doesn't count the `additionalOperations` of a path either, because Respect cannot call them.
- An object query parameter in the `form` style is covered when a step sends any of its properties as a query key.
  A key that is also the name of another query parameter covers only that parameter.
  With `explode: false`, only a query key with the name of the parameter covers it.
  An object query parameter in the `deepObject` style is covered when a step sends a `name[property]` key.
- Each property of a form-urlencoded `querystring` schema counts as its own parameter, named after the parameter and the key, for example `search.status`.
  A `querystring` parameter with any other media type, or with a schema that documents no keys, counts as one parameter.
- For a form-urlencoded or multipart request body, only the fields of the form are counted, not the properties nested in them.
  Bodies in other formats, such as XML, are not counted.
- A schema under a media type range, such as `*/*` or `application/*`, counts as the schema of a JSON body.
  The range describes JSON bodies too.
- Respect collects schema properties from `properties`, `items`, `allOf`, `oneOf`, and `anyOf`.
  Respect doesn't count properties marked `readOnly` in requests or properties marked `writeOnly` in responses, because those properties aren't expected there.
  Respect follows a schema that references itself for one level of nesting.
  For example, it counts `cause.title`, but not `cause.cause.title`.
  Schemas that reference each other are followed until one of them repeats, and only where they first appear in a body.
  Where they appear again, the properties nested in them are not counted.

With `--coverage` and `--json-output` together, the JSON logs of each file include a `coverage` list with an entry for every API description.
An entry holds the same totals as the terminal output and, for every operation, the items the steps covered and the items they missed.
For an operation that no step called, `missing` lists the parameters and the response codes, and `missingProperties` gives the number of schema properties.
The `url` of a description in a local file is its path from the working directory.
The following entry is shortened to one of its three operations and a few of the items:

```json
{
  "name": "menu-api",
  "url": "cafe-menu.yaml",
  "totals": {
    "operations": { "covered": 2, "total": 3 },
    "parameters": { "covered": 2, "total": 4 },
    "properties": { "covered": 8, "total": 17 },
    "responses": { "covered": 2, "total": 5 }
  },
  "operations": [
    {
      "method": "GET",
      "path": "/menu",
      "operationId": "listMenuItems",
      "covered": [
        { "kind": "operation" },
        { "kind": "parameter", "in": "query", "name": "limit" },
        { "kind": "response", "status": "400" },
        { "kind": "property", "target": "response", "status": "400", "path": "title" }
      ],
      "missing": [
        { "kind": "parameter", "in": "query", "name": "search" },
        { "kind": "response", "status": "200" },
        { "kind": "property", "target": "response", "status": "200", "path": "items[].name" }
      ]
    }
  ]
}
```

A property `path` is relative to the body, and `[]` marks the items of an array.
Coverage does not affect the exit code.

## Examples

- Run the tests by running the following command: `npx @redocly/cli@latest respect <your-test-file>`.
- Run multiple tests by running the following command: `npx @redocly/cli@latest respect <your-test-file-one> <your-test-file-two>`.
- Run multiple tests by running the following command with bash selector : `npx @redocly/cli@latest respect $(find ./path-to-tests-folder -type f -name '*.arazzo.yaml')`.

**Example output**

```bash
Running workflow warp.arazzo.yaml / missionLostInvention

  ✓ POST /anchors - step setAnchorToCurrentTime
    ✓ status code check (Response code 201 matches one of description codes: [201, 409])
    ✓ content-type check
    ✓ schema check

  ✓ POST /timelines - step createTimelineTo1889
    ✓ status code check (Response code 201 matches one of description codes: [201])
    ✓ content-type check
    ✓ schema check

  ✓ POST /travels - step travelTo1889
    ✓ status code check (Response code 200 matches one of description codes: [200, 400])
    ✓ content-type check
    ✓ schema check

  ✓ POST /items - step findAndRegisterBlueprint
    ✓ status code check (Response code 200 matches one of description codes: [200, 409])
    ✓ content-type check
    ✓ schema check

  ✓ POST /paradox-checks - step avoidParadox
    ✓ success criteria check
    ✓ success criteria check
    ✓ status code check (Response code 200 matches one of description codes: [200, 400])
    ✓ content-type check
    ✓ schema check

  ✓ POST /travels - step returnToPresent
    ✓ status code check (Response code 200 matches one of description codes: [200, 400])
    ✓ content-type check
    ✓ schema check


  Summary for warp.arazzo.yaml
  
  Workflows: 1 passed, 1 total
  Steps: 6 passed, 6 total
  Checks: 20 passed, 20 total
  Time: 1060ms


┌──────────────────────────────────────────────────────────┬────────────┬─────────┬─────────┬──────────┬─────────┐
│ Filename                                                 │ Workflows  │ Passed  │ Failed  │ Warnings │ Skipped │
├──────────────────────────────────────────────────────────┼────────────┼─────────┼─────────┼──────────┼─────────┤
│ ✓ warp.arazzo.yaml                                       │ 1          │ 1       │ -       │ -        │ -       │
└──────────────────────────────────────────────────────────┴────────────┴─────────┴─────────┴──────────┴─────────┘
```

## Resources

- Learn more about using mTLS with Respect in [Use mTLS](https://redocly.com/docs/respect/guides/mtls-cli).
- Follow steps to test API sequences in [Test a sequence of API calls](https://redocly.com/docs/respect/guides/test-api-sequences).
- Learn what Respect is and how you can use it to test API in the [Respect](https://redocly.com/docs/respect) concept document.
- [Learn Arazzo](https://redocly.com/learn/arazzo/what-is-arazzo).

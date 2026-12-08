# `score`

## Introduction

The `score` command analyzes an OpenAPI description and produces a composite **Agent Readiness** score (0–100) that measures how easy the API is to integrate and how usable it is by AI agents and LLM-based tooling. Higher is better.

In addition to the top-level score, the command reports normalized subscores, raw metrics for every operation, and a list of **hotspot operations** — the endpoints most likely to cause integration friction — along with human-readable explanations.

Before scoring, the command applies the decorators from the [configuration file](../configuration/index.md): those set at the top level and those set for the API in `apis`.

{% admonition type="warning" name="Important" %}
The `score` command is considered an experimental feature. This means it's still a work in progress and may go through major changes.

The `score` command supports OpenAPI 3.x descriptions only.
It fails on a description with a `$ref` that doesn't resolve, because the score would leave out the target of that `$ref`.
{% /admonition %}

### Metrics

The following raw metrics are collected per operation and aggregated across the document:

| Metric                             | Description                                                                                                                                                                                                                                                      |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Parameter count                    | Total parameters (path, query, header, cookie) per operation.                                                                                                                                                                                                    |
| Required parameter count           | How many of those parameters are required.                                                                                                                                                                                                                       |
| Request body presence              | Whether the operation defines a request body.                                                                                                                                                                                                                    |
| Top-level writable field count     | Number of non-`readOnly` top-level properties in request schemas.                                                                                                                                                                                                |
| Max request/response schema depth  | Deepest nesting level in request and response schemas.                                                                                                                                                                                                           |
| Polymorphism count                 | Number of `oneOf`, `anyOf`, and `allOf` usages. `anyOf` is penalized more heavily because it allows ambiguous combinations of schemas, making it harder for consumers and AI agents to determine the correct shape.                                              |
| Property count                     | Total schema properties across request and response.                                                                                                                                                                                                             |
| Description coverage               | Fraction of operations, parameters, and schema properties that have descriptions.                                                                                                                                                                                |
| Ambiguous identifier count         | Parameters with generic names (e.g. `id`, `name`, `type`) and no description.                                                                                                                                                                                    |
| Constraint coverage                | Fraction of schema properties that have at least one constraining keyword (`enum`, `const`, `format`, `pattern`, `minimum`, `maximum`, `minLength`, `maxLength`, etc.), also in their array items or in a schema they compose with `allOf`, `oneOf`, or `anyOf`. |
| Request/response example coverage  | Whether request and response media types include `example` or `examples`. An operation without a request or response body needs no example for it.                                                                                                               |
| Structured error response coverage | How many 4xx/5xx responses include a content schema or meaningful description.                                                                                                                                                                                   |
| Cross-operation dependency depth   | Inferred from shared `$ref` usage across operations. Operations that share many schemas form a dependency graph; deeper graphs indicate tightly coupled multi-step interactions.                                                                                 |

The schema, example, and dependency metrics read request bodies and success responses.
Error responses count only toward structured error coverage.
An `example` or `examples` on a schema property also counts as an example for its request or response.
In OpenAPI 3.1 and 3.2, a `description` next to a parameter `$ref` counts for that parameter.
A `description`, constraint, `example`, `examples`, or `readOnly` next to a schema property `$ref` also counts for that property.

### Subscores

The following subscores are normalized to 0–1 and combined into the composite Agent Readiness score:

`parameterSimplicity`, `schemaSimplicity`, `documentationQuality`, `constraintClarity`, `exampleCoverage`, `errorClarity`, `dependencyClarity`, `identifierClarity`, `polymorphismClarity`, `discoverability`.

The `discoverability` subscore reflects the total number of operations in the API. Larger APIs (approaching 1,000+ operations) receive a lower discoverability score because finding the right endpoint becomes harder for both humans and AI agents.

### Hotspots

The command identifies the operations with the lowest scores and provides reasons such as:

- "High parameter count (N)"
- "Deep schema nesting (depth M)"
- "Polymorphism (anyOf) without discriminator"
- "Missing request and response examples"
- "No structured error responses (4xx/5xx)"
- "Missing operation description"

### Recommendations

The command also ranks the edits that raise the score by their simulated impact.
Each recommendation names one kind of edit, the subscore it moves, the number of places it fixes, and the operations it touches.
A place that several operations share, such as a property of a schema in `components`, counts once.
Edits that don't change the score are left out.

| Kind                    | Edit                                                                                        | Subscore               |
| ----------------------- | ------------------------------------------------------------------------------------------- | ---------------------- |
| `operation-description` | Add a description to each operation.                                                        | `documentationQuality` |
| `parameter-description` | Add a description to each parameter. A parameter with a description is no longer ambiguous. | `documentationQuality` |
| `property-description`  | Add a description to each schema property.                                                  | `documentationQuality` |
| `request-example`       | Add an example to each request body.                                                        | `exampleCoverage`      |
| `response-example`      | Add an example to the success responses that declare a body.                                | `exampleCoverage`      |
| `structured-error`      | Add a schema or a description to each 4xx and 5xx response.                                 | `errorClarity`         |
| `constraint`            | Add constraints, such as `enum`, `format`, or `maxLength`, to schema properties.            | `constraintClarity`    |

The impact of a recommendation is the score change from that edit alone, so the impacts don't add up.
The **reachable** score is the score with every recommended safe edit made together.
A constraint is not a safe edit: a constraint that the API doesn't enforce narrows its contract.
Add only the constraints that the API already enforces; the reachable score leaves them out.

The command simulates the edits on the collected metrics and never changes your files.

The JSON output also lists **design findings**: the structural problems that no documentation edit fixes, such as:

- high parameter count
- deep schema nesting
- polymorphism
- high dependency depth

Each finding names the operations it affects.

## Usage

```bash
redocly score <api>...
redocly score <api> --format=json
redocly score <api>... --format=ndjson
```

## Options

| Option               | Type     | Description                                                                                                                                                                                                                        |
| -------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| apis                 | [string] | **REQUIRED.** Paths to the API description filenames or aliases that you want to score. A glob scores every file it matches. An API that fails doesn't stop the others. Refer to [the API section](#specify-api) for more details. |
| --config             | string   | Specify path to the [configuration file](../configuration/index.md).                                                                                                                                                               |
| --format             | string   | Format for the output. `json` takes one API.<br />**Possible values:** `stylish`, `json`, `ndjson`. Default value is `stylish`.                                                                                                    |
| --operation-details  | boolean  | Print a per-operation metrics table sorted by property count. Only the `stylish` format prints it.                                                                                                                                 |
| --debug-operation-id | string   | Print a detailed schema breakdown for a specific operation (by `operationId` or `METHOD /path`). Not available with `ndjson`.                                                                                                      |
| --help               | boolean  | Show help.                                                                                                                                                                                                                         |
| --lint-config        | string   | Specify the severity level for the configuration file. <br/> **Possible values:** `warn`, `error`, `off`. Default value is `warn`.                                                                                                 |

## Examples

### Specify API

#### Pass an API directly

```bash
redocly score openapi/openapi.yaml
```

### Specify output format

#### Stylish output (default)

The default output format shows a human-readable summary in your terminal.

```sh
  Scores

  Agent Readiness:  68.3/100
  Reachable:        74.9/100 with every safe edit

  Subscores

  Parameter Simplicity     [████████████████░░░░] 80%
  Schema Simplicity        [██████████████░░░░░░] 70%
  Documentation Quality    [████████████░░░░░░░░] 60%
  Constraint Clarity       [██████████░░░░░░░░░░] 50%
  Example Coverage         [████████████████████] 100%
  Error Clarity            [████████████████░░░░] 80%
  Dependency Clarity       [██████████████████░░] 90%
  Identifier Clarity       [████████████████████] 100%
  Polymorphism Clarity     [████████████████████] 100%
  Discoverability          [████████████████████] 100%

  Top 2 Hotspot Operations

  POST /orders (createOrder)
    Agent Readiness: 38.7
    - High parameter count (12)
    - Deep schema nesting (depth 6)
    - Missing request and response examples

  PUT /orders/{id} (updateOrder)
    Agent Readiness: 44.0
    - Polymorphism (anyOf) without discriminator (3 anyOf)
    - No structured error responses (4xx/5xx)
```

#### JSON output

Use `--format=json` for machine-readable output:

```bash
redocly score openapi.yaml --format=json
```

The JSON output includes the full data: top-level scores, subscores, per-operation raw metrics, per-operation scores, dependency depths, hotspot details with reasoning, the reachable score, the recommendations sorted by impact, and the design findings.

The JSON format is suitable for CI pipelines, quality gates, or feeding results into dashboards.

#### NDJSON output

Use `--format=ndjson` to score several API descriptions in one run:

```bash
redocly score users.yaml orders.yaml --format=ndjson
```

The command prints one JSON line for each API, in the order of the arguments, as soon as it finishes that API.
A glob gives a line for each file it matches, sorted by path.
Each line has the fields of the JSON output, plus `api` and `totalTimeMs`.
`api` is the argument as you passed it, or the matched path for a glob.
`totalTimeMs` is the time to score that API in milliseconds.

When the command can't score an API, the line has `errorCode` and `error` instead of the scores, and the command goes on with the next API.
`errorCode` names the kind of failure, and `error` describes it.
The command exits with code `1` when any API fails.

```json
{"api":"users.yaml","totalTimeMs":412,"agentReadiness":81.9,"reachableScore":86.8,...}
{"api":"orders.yaml","totalTimeMs":35,"errorCode":"parse","error":"Failed to parse API description at orders.yaml: ..."}
```

| `errorCode`         | The API description                                                                                               |
| ------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `not-found`         | Doesn't exist or can't be read.                                                                                   |
| `parse`             | Isn't valid YAML or JSON.                                                                                         |
| `not-an-api`        | Is empty or isn't an API description.                                                                             |
| `unsupported-spec`  | Is a description other than OpenAPI 3.x, such as Swagger 2.0 or AsyncAPI.                                         |
| `unresolved-ref`    | Has a `$ref` that doesn't resolve, such as a missing file or a URL that can't be loaded.                          |
| `invalid-structure` | Doesn't follow the OpenAPI structure, such as `paths: hello` or a property that isn't expected there.             |
| `config`            | Fails with the configuration file, such as a decorator that can't read its file or an overlay that fails to load. |
| `unexpected`        | Hits an error in the CLI. Please report it.                                                                       |

### Rank the edits that raise the score

The stylish output shows the reachable score below the Agent Readiness score, and the recommendations after the hotspots:

```sh
  Agent Readiness:  79.6/100
  Reachable:        83.0/100 with every safe edit

  ...

  Recommendations

   +2.9  Add constraints to schema properties (14 operations)
         Contract risk: add only the constraints the API already enforces.
   +1.8  Add descriptions to schema properties (13 operations)
   +0.3  Add response examples (4 operations)
   +0.3  Add request body examples (3 operations)
```

---
seo:
  title: merge command in Redocly CLI v2
  description: Combine two OpenAPI descriptions of the same API. Add examples, descriptions, and error responses from tests while keeping the schemas from your application.
---

# `merge`

{% admonition type="warning" name="Experimental" %}
The `merge` command is experimental and may change.
{% /admonition %}

Use `merge` when two tools describe the same API.
For example, your application can export every operation and its schemas, while your tests document a few operations with request examples and error responses.
Put the complete description first.

```sh
redocly merge application.json tests.yaml -o openapi.yaml
redocly lint openapi.yaml --extends=spec
```

To combine separate APIs with distinct operations, use [`join`](./join.md).
To follow references from a single root file, use [`bundle`](./bundle.md).

## Usage

```sh
redocly merge <base> <supplement> [--output <file>]
```

Both inputs must use the same OpenAPI major and minor version.
For example, you can merge 3.0.1 with 3.0.3.
The command supports OpenAPI 3.0, 3.1, and 3.2 and accepts a mix of YAML and JSON.
If you use springdoc with a test generator that emits OpenAPI 3.0, set `springdoc.api-docs.version=OPENAPI_3_0` in your application's properties.

| Argument or option | Type    | Description                                                                                            |
| ------------------ | ------- | ------------------------------------------------------------------------------------------------------ |
| base               | string  | **REQUIRED.** File, URL, or API name in your configuration with the schemas and operation IDs to keep. |
| supplement         | string  | **REQUIRED.** File, URL, or API name with additional documentation and operations.                     |
| --config           | string  | Path to the Redocly configuration file.                                                                |
| --help             | boolean | Show help.                                                                                             |
| --lint-config      | string  | Severity for configuration problems. One of `warn` (default), `error`, or `off`.                       |
| --output, -o       | string  | Write to a `.yaml`, `.yml`, or `.json` file. Omit this option to print YAML to stdout.                 |

## Gradually move API documentation to Spring REST Docs

A Spring Boot service can use springdoc to describe every endpoint while the team adds Spring REST Docs tests one operation at a time.
Write descriptions and examples alongside the assertions that exercise the public API.
For example, explain how a customer finds an order number on their receipt.
That information stays useful when a developer renames a controller method or reorganizes the Java classes.

In this café example, springdoc exposes the full API at `/v3/api-docs`.
Three MockMvc tests cover two of four operations.
They use [REST Docs API Spec](https://github.com/ePages-de/restdocs-api-spec) to generate resource snippets from the requests and responses.
The Gradle plugin's `openapi3` task combines those snippets into the supplement.

With the application running locally on port 8080 and both generators targeting OpenAPI 3.0, run the following commands from the Spring project.

```sh
./gradlew clean openapi3
redocly merge http://localhost:8080/v3/api-docs build/api-spec/openapi3.yaml -o build/merged.yaml
redocly lint build/merged.yaml --extends=spec
```

- Two tests for `GET /orders/{id}` check a successful lookup and a missing order.
  The merged operation keeps the integer path parameter and the application's response model.
  It gains the parameter description, recorded examples for both outcomes, and the `404` response schema.
- A test for `POST /orders` adds a request example and the recorded `201` response.
- The application still supplies `GET /orders` and `GET /menu` in full.

As each test takes over a description or example, you can remove the duplicate documentation annotation from the application.
Keep constraints and stable operation IDs that clients rely on.
Run the tests and merge both descriptions in CI so reviewers can compare the published examples with the behavior the tests verify.

## How operations match

The command matches the **exact path and HTTP method**, even if one description omits the `operationId`.
For example, `GET /orders/{id}` and `DELETE /orders/{id}` stay separate.
Use the same path parameter names in both inputs.

If the operation IDs differ, the command warns you and keeps the base ID.
Links in the supplement that use the other ID follow the retained ID.
If the base has no ID, it takes the ID from the supplement.
The command stops before writing the file if the result would repeat an operation ID or contain paths that differ only by parameter name.

## What the merged description contains

- The base supplies the API metadata, servers, and root security requirements.
  The command combines operations under `paths` and keeps any webhooks from the base.
  Operations that appear in only one input stay in the result.
  A new operation carries over its security requirements and any schemes they reference.
  If the base requires authentication and the supplement leaves a new operation public, `merge` sets `security: []` on that operation.
  If a scheme name has conflicting definitions, rename one before merging.
- For matching operations, the supplement supplies nonempty summaries and descriptions.
  The base keeps its security requirements and tags.
- Parameters match by `in` and `name`.
  Header names are case-insensitive.
  The command accounts for parameters inherited from the path and keeps the base type, format, and required flag.
- Responses match by status code.
  A description that only repeats the status code leaves the base description in place.
  A new status such as `404` brings its schema and examples with it.
- Request and response bodies match by media type.
  For example, `application/json;charset=UTF-8` can add examples to `application/json`.
  The command ignores charset, parameter order, and capitalization of media types and parameter names.
  It preserves the case of other parameter values, so different versions or profiles stay separate.
  The base schema keeps its constraints and references.
  The supplement can fill in missing descriptions and examples on corresponding schema properties and array items.
  All uses of a shared schema see those additions.
- The supplement takes precedence for a single example or a named example with the same name.
  If one input uses `example` and the other uses `examples`, the result keeps both under `examples`.
  Some test generators serialize JSON examples as strings.
  For JSON media types, the command decodes objects and arrays when they match the declared schema type, including nullable types such as `type: [object, "null"]`.
  If the schema also permits strings, the command keeps the original string.

The command bundles referenced files and renames conflicting components.
References and discriminator mappings from the supplement follow the new names.
The command converts references to named schema anchors in the supplement to JSON pointers to avoid conflicts with anchors in the base.
It skips configured preprocessors and decorators.
If you need those transformations, run `bundle` on each input first.
Choose an output file separate from the inputs and their referenced files.

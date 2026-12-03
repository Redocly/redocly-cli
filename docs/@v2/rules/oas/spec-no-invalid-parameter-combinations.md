---
slug: /docs/cli/rules/oas/spec-no-invalid-parameter-combinations
---

# spec-no-invalid-parameter-combinations

Ensures that Parameter and Header objects have valid combinations of fields according to the OpenAPI specification.

| OAS | Compatibility |
| --- | ------------- |
| 2.0 | ❌            |
| 3.0 | ✅            |
| 3.1 | ✅            |
| 3.2 | ✅            |

```mermaid
flowchart TD

Root ==> Paths --> PathItem --> Operation --> Parameter
PathItem --> Parameter
Operation --> Responses --> Header
Root ==> Components --> Parameter
Components --> Header

style Parameter fill:#codaf9,stroke:#0044d4,stroke-width:5px
style Header fill:#codaf9,stroke:#0044d4,stroke-width:5px

```

## API design principles

The [Parameter Object](https://spec.openapis.org/oas/v3.2.0.html#parameter-object) has requirements that depend on more than one field, so the `struct` rule cannot check them.
This rule reports the following combinations:

- A parameter with `in: path` that does not have `required: true`.
- A parameter with `in: path` whose `name` contains `{` or `}`.
  Such a name cannot match a template expression in the path.
- A parameter or a header with both `schema` and `content`.
- A parameter or a header with both `example` and `examples`.

A description with one of these combinations is not valid, and tools can read it in different ways.

## Configuration

| Option   | Type   | Description                                                                               |
| -------- | ------ | ----------------------------------------------------------------------------------------- |
| severity | string | Possible values: `off`, `warn`, `error`. Default `warn` (in `recommended` configuration). |

An example configuration:

```yaml
rules:
  spec-no-invalid-parameter-combinations: error
```

## Examples

Given this configuration:

```yaml
rules:
  spec-no-invalid-parameter-combinations: error
```

Example of **incorrect** parameters:

```yaml
paths:
  /orders/{orderId}:
    get:
      parameters:
        - name: orderId
          in: path
          required: false
          schema:
            type: string
        - name: status
          in: query
          schema:
            type: string
          content:
            application/json:
              schema:
                type: string
        - name: limit
          in: query
          schema:
            type: integer
          example: 10
          examples:
            small:
              value: 10
```

Example of **correct** parameters:

```yaml
paths:
  /orders/{orderId}:
    get:
      parameters:
        - name: orderId
          in: path
          required: true
          schema:
            type: string
        - name: status
          in: query
          schema:
            type: string
        - name: limit
          in: query
          schema:
            type: integer
          examples:
            small:
              value: 10
```

## Related rules

- [struct](../common/struct.md)
- [path-parameters-defined](./path-parameters-defined.md)
- [spec-querystring-parameters](./spec-querystring-parameters.md)
- [spec-example-values](./spec-example-values.md)

## Resources

- [Rule source](https://github.com/Redocly/redocly-cli/blob/main/packages/core/src/rules/oas3/spec-no-invalid-parameter-combinations.ts)
- [Parameter object docs](https://redocly.com/docs/openapi-visual-reference/parameter/)
- [Header object docs](https://redocly.com/docs/openapi-visual-reference/header/)

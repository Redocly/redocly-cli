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
- A header parameter name, or a key of a response or Encoding Object `headers` map, that is not an HTTP field-name token.
- `allowReserved` when it is used with `content` or with a parameter location and style where percent-encoding does not apply.
  The applicable locations depend on the OpenAPI version.

A description with one of these combinations is not valid, and tools can read it in different ways.

## HTTP header names

For `in: header` parameters and keys in response and Encoding Object `headers` maps, the name must be an HTTP field name.
[RFC 9110 section 5.1](https://www.rfc-editor.org/rfc/rfc9110.html#section-5.1) defines `field-name` as a token, and [section 5.6.2](https://www.rfc-editor.org/rfc/rfc9110.html#section-5.6.2) defines a token as one or more `tchar` characters.
This also applies to OpenAPI 3.0 and 3.1, whose specifications refer to the HTTP field-name grammar in RFC 7230.

Incorrect:

```yaml
parameters:
  - name: 'Bad[Header]'
    in: header
    schema:
      type: string
responses:
  '200':
    description: OK
    headers:
      'Bad Header':
        schema:
          type: string
```

Correct:

```yaml
parameters:
  - name: X-Request-ID
    in: header
    schema:
      type: string
responses:
  '200':
    description: OK
    headers:
      X-Request-ID:
        schema:
          type: string
```

## `allowReserved`

The [`allowReserved` Parameter Object field](https://spec.openapis.org/oas/v3.2.0.html#parameter-object) is defined differently across OpenAPI versions.
In [OAS 3.0.4](https://spec.openapis.org/oas/v3.0.4.html#parameter-object) and [OAS 3.1.1](https://spec.openapis.org/oas/v3.1.1.html#parameter-object), it only applies to query parameters.
In OAS 3.2, it applies when the parameter's `in` and `style` automatically percent-encode; it does not apply to headers or to cookies with `style: cookie`.
A parameter using `content` cannot use `allowReserved` in any version.

Incorrect in OAS 3.1:

```yaml
name: X-Request-ID
in: header
allowReserved: false
schema:
  type: string
```

Correct in OAS 3.1:

```yaml
name: search
in: query
allowReserved: true
schema:
  type: string
```

Incorrect in OAS 3.2:

```yaml
name: session
in: cookie
style: cookie
allowReserved: true
schema:
  type: string
```

Correct in OAS 3.2:

```yaml
name: session
in: cookie
style: form
allowReserved: true
schema:
  type: string
```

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

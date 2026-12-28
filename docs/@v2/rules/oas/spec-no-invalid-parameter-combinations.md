---
slug: /docs/cli/rules/oas/spec-no-invalid-parameter-combinations
seo:
  description: Ensure OpenAPI Parameter and Header Objects use valid field combinations and HTTP header names with the spec-no-invalid-parameter-combinations rule.
---

# spec-no-invalid-parameter-combinations

Ensures that Parameter and Header Objects have valid combinations of fields according to the OpenAPI specification.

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
Operation --> Responses --> HeadersMap --> Header
Operation --> RequestBody --> MediaType --> Encoding --> HeadersMap
Root ==> Components --> Parameter
Components --> Header

style Parameter fill:#codaf9,stroke:#0044d4,stroke-width:5px
style HeadersMap fill:#codaf9,stroke:#0044d4,stroke-width:5px
style Header fill:#codaf9,stroke:#0044d4,stroke-width:5px

```

## API design principles

The [Parameter Object](https://spec.openapis.org/oas/v3.2.0.html#parameter-object) has requirements that depend on more than one field, so the `struct` rule cannot check them.
This rule reports the following combinations:

- A Parameter Object with `in: path` that does not have `required: true`.
- A Parameter Object with `in: path` whose `name` contains `{` or `}`.
  Such a name cannot match a template expression in the path.
- A Parameter or Header Object with both `schema` and `content`.
- A Parameter or Header Object with both `example` and `examples`.
- A header Parameter Object, or a Header Object in a Response or Encoding Object, whose name is not a valid HTTP field name.
- A Parameter Object with `allowReserved` and `content`, or with `allowReserved` in a location where the field does not apply.
  The locations depend on the OpenAPI version, as described in [`allowReserved` locations](#allowreserved-locations).

These combinations may be invalid or ambiguous to tools.
For `allowReserved`, tools ignore the field in locations where it does not apply.

### HTTP Header names

For `in: header` Parameter Objects and keys in Response and Encoding Object `headers` maps, the name must be an HTTP field name.
[RFC 9110 section 5.1](https://www.rfc-editor.org/rfc/rfc9110.html#section-5.1) defines `field-name` as a token.
[Section 5.6.2](https://www.rfc-editor.org/rfc/rfc9110.html#section-5.6.2) defines a token as one or more `tchar` characters.
The same requirement applies to OpenAPI 3.0 and 3.1, whose specifications refer to the field-name grammar in RFC 7230.

Example of **incorrect** Header names:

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

Example of **correct** Header names:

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

### `allowReserved` locations

OpenAPI versions define the [`allowReserved` field](https://spec.openapis.org/oas/v3.2.0.html#parameter-object) of a Parameter Object differently.
In [OpenAPI 3.0](https://spec.openapis.org/oas/v3.0.4.html#parameter-object) and [OpenAPI 3.1](https://spec.openapis.org/oas/v3.1.1.html#parameter-object), it applies only to query Parameters.
In OpenAPI 3.2, it applies when the Parameter's `in` and `style` percent-encode its value.
It does not apply to headers or to cookies with `style: cookie`.
In all versions, a Parameter Object with `content` cannot use `allowReserved`.

Example of **incorrect** `allowReserved` in OpenAPI 3.1:

```yaml
name: X-Request-ID
in: header
allowReserved: false
schema:
  type: string
```

Example of **correct** `allowReserved` in OpenAPI 3.1:

```yaml
name: search
in: query
allowReserved: true
schema:
  type: string
```

Example of **incorrect** `allowReserved` in OpenAPI 3.2:

```yaml
name: session
in: cookie
style: cookie
allowReserved: true
schema:
  type: string
```

Example of **correct** `allowReserved` in OpenAPI 3.2:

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

Example of **incorrect** Parameter Objects:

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

Example of **correct** Parameter Objects:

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
- [Parameter Object docs](https://redocly.com/docs/openapi-visual-reference/parameter/)
- [Header Object docs](https://redocly.com/docs/openapi-visual-reference/header/)

---
slug: /docs/cli/rules/oas/no-invalid-media-type-examples
---

# no-invalid-media-type-examples

Disallow invalid media type examples by ensuring they comply with the corresponding schema definitions.

| OAS | Compatibility |
| --- | ------------- |
| 2.0 | ❌            |
| 3.0 | ✅            |
| 3.1 | ✅            |
| 3.2 | ✅            |

```mermaid
flowchart TD

Root ==> Paths --> PathItem --> Operation --> MediaType --> Example
                                              MediaType --> Examples --> Example

Root ==> components

subgraph components
NamedExamples
end

NamedExamples --> Example

style Example fill:#codaf9,stroke:#0044d4,stroke-width:5px
```

## API design principles

"Got examples?" (One of the great advertising campaigns of the 1990s... or was that **got milk?**)

In any case, those examples should be valid if someone tries them out.
However, what are the odds they are valid if they clash with the schema defined? Very little.
Most likely there is either a mistake with the example or the schema (or both).

Trust us.
It's much nicer to get this alert from Redocly before you ship than from your biggest customer three months later.

The rule skips an `example` or `value` written as a string for an XML media type, such as `application/xml`.
That string is the serialized document, so there is no data structure to compare with the schema.
A `dataValue` (OpenAPI 3.2) holds the data itself, so the rule still checks it.

## Configuration

| Option                    | Type    | Description                                                                   |
| ------------------------- | ------- | ----------------------------------------------------------------------------- |
| severity                  | string  | Possible values: `off`, `warn`, `error`. Default `warn`.                      |
| allowAdditionalProperties | boolean | Determines if additional properties are allowed in examples. Default `false`. |

An example configuration:

```yaml
rules:
  no-invalid-media-type-examples:
    severity: error
    allowAdditionalProperties: false
```

## Examples

Given this configuration:

```yaml
rules:
  no-invalid-media-type-examples:
    severity: error
    allowAdditionalProperties: false
```

Example of an **incorrect** media type example:

```yaml
post:
  requestBody:
    content:
      application/json:
        schema:
          type: object
          properties:
            make:
              type: string
            model:
              type: string
            year:
              type: integer
        examples:
          tesla:
            summary: Red Tesla
            value:
              make: Tesla
              model: Y
              year: '2022'
```

> This example produces an error because the year is a string instead of an integer.

Example of a **correct** media type example:

```yaml
post:
  requestBody:
    content:
      application/json:
        schema:
          type: object
          properties:
            make:
              type: string
            model:
              type: string
            year:
              type: integer
        examples:
          tesla:
            summary: Red Tesla
            value:
              make: Tesla
              model: Y
              year: 2022
```

Example of **incorrect** media type example due to additional property:

```yaml
post:
  requestBody:
    content:
      application/json:
        schema:
          type: object
          properties:
            make:
              type: string
            model:
              type: string
            year:
              type: integer
        examples:
          tesla:
            summary: Red Tesla
            value:
              make: Tesla
              model: Y
              year: 2022
              color: red
```

### OpenAPI 3.2 `dataValue`

In OpenAPI 3.2, provide the structured example in `dataValue`, which is validated against the schema the same way `value` is.
When `dataValue` is present, `value` must be absent (see [spec-example-values](./spec-example-values.md)).

Example of an **incorrect** `dataValue`:

```yaml
post:
  requestBody:
    content:
      application/json:
        schema:
          type: object
          properties:
            make:
              type: string
            year:
              type: integer
        examples:
          tesla:
            summary: Red Tesla
            dataValue:
              make: Tesla
              year: '2022'
```

> This example produces an error because the year is a string instead of an integer.

Example of a **correct** `dataValue`:

```yaml
post:
  requestBody:
    content:
      application/json:
        schema:
          type: object
          properties:
            make:
              type: string
            year:
              type: integer
        examples:
          tesla:
            summary: Red Tesla
            dataValue:
              make: Tesla
              year: 2022
```

## Related rules

- [no-invalid-parameter-examples](./no-invalid-parameter-examples.md)
- [no-invalid-schema-examples](./no-invalid-schema-examples.md)
- [no-enum-type-mismatch](../common/no-enum-type-mismatch.md)

## Resources

- [Rule source](https://github.com/Redocly/redocly-cli/blob/main/packages/core/src/rules/oas3/no-invalid-media-type-examples.ts)
- [Example docs](https://redocly.com/docs/openapi-visual-reference/example/)
- [Media type object docs](https://redocly.com/docs/openapi-visual-reference/media-type/)

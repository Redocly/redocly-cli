---
slug: /docs/cli/rules/oas/spec-no-invalid-xml-combinations
---

# spec-no-invalid-xml-combinations

Ensures that XML objects do not use the `nodeType` field together with the deprecated `attribute` or `wrapped` field.

| OAS | Compatibility |
| --- | ------------- |
| 2.0 | ❌            |
| 3.0 | ❌            |
| 3.1 | ❌            |
| 3.2 | ✅            |

```mermaid
flowchart TD

Root ==> Components --> Schema --> Xml
Schema --> Schema

style Xml fill:#codaf9,stroke:#0044d4,stroke-width:5px

```

## API design principles

OpenAPI 3.2 adds the `nodeType` field to the [XML Object](https://spec.openapis.org/oas/v3.2.0.html#xml-object) and deprecates the `attribute` and `wrapped` fields.
The specification does not allow a deprecated field in an XML object that has `nodeType`, because the two can contradict each other.

This rule reports the following combinations:

- An XML object with both `nodeType` and `attribute`.
  Remove `attribute`, because `nodeType` replaces it: `nodeType: attribute` in place of `attribute: true`.
- An XML object with both `nodeType` and `wrapped`.
  Remove `wrapped`, because `nodeType` replaces it: `nodeType: element` in place of `wrapped: true`.

## Configuration

| Option   | Type   | Description                                                                                |
| -------- | ------ | ------------------------------------------------------------------------------------------ |
| severity | string | Possible values: `off`, `warn`, `error`. Default `error` (in `recommended` configuration). |

An example configuration:

```yaml
rules:
  spec-no-invalid-xml-combinations: error
```

## Examples

Given this configuration:

```yaml
rules:
  spec-no-invalid-xml-combinations: error
```

Example of **incorrect** XML objects:

```yaml
components:
  schemas:
    MenuItem:
      type: object
      properties:
        id:
          type: string
          xml:
            attribute: true
            nodeType: attribute
        tags:
          type: array
          xml:
            wrapped: true
            nodeType: element
          items:
            type: string
```

Example of **correct** XML objects:

```yaml
components:
  schemas:
    MenuItem:
      type: object
      properties:
        id:
          type: string
          xml:
            nodeType: attribute
        tags:
          type: array
          xml:
            nodeType: element
          items:
            type: string
```

## Related rules

- [struct](../common/struct.md)
- [spec-example-values](./spec-example-values.md)
- [spec-no-invalid-encoding-combinations](./spec-no-invalid-encoding-combinations.md)
- [spec-no-invalid-parameter-combinations](./spec-no-invalid-parameter-combinations.md)

## Resources

- [Rule source](https://github.com/Redocly/redocly-cli/blob/main/packages/core/src/rules/oas3/spec-no-invalid-xml-combinations.ts)
- [Schema docs](https://redocly.com/docs/openapi-visual-reference/schemas/)

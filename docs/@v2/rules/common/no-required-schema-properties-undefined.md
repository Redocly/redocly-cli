---
slug: /docs/cli/rules/common/no-required-schema-properties-undefined
---

# no-required-schema-properties-undefined

Ensures there are no required schema properties that are undefined.

| OAS | Compatibility |
| --- | ------------- |
| 2.0 | ✅            |
| 3.0 | ✅            |
| 3.1 | ✅            |
| 3.2 | ✅            |

| AsyncAPI | Compatibility |
| -------- | ------------- |
| 2.6      | ✅            |
| 3.0      | ✅            |

```mermaid
flowchart TD

Root ==> Components ==> Schemas

style Schemas fill:#codaf9,stroke:#0044d4,stroke-width:5px
```

| Arazzo | Compatibility |
| ------ | ------------- |
| 1.0    | ✅            |

## API design principles

If a required schema property is declared but not defined, this rule informs you which of the required schema properties are missing.

## Configuration

| Option   | Type   | Description                                                                               |
| -------- | ------ | ----------------------------------------------------------------------------------------- |
| severity | string | Possible values: `off`, `warn`, `error`. Default `warn` (in `recommended` configuration). |

An example configuration:

```yaml
rules:
  no-required-schema-properties-undefined: error
```

## Examples

Given this configuration:

```yaml
rules:
  no-required-schema-properties-undefined: error
```

Example of **incorrect** schema properties:

```yaml
schemas:
  Pet:
    type: object
    required:
      - id
      - name
    properties:
      id:
        type: integer
        format: int64
```

Expected error message when linting incorrect schema example:

```bash
Required property 'name' is undefined.
```

Example of **correct** schema properties:

```yaml
schemas:
  Pet:
    type: object
    required:
      - id
      - name
    properties:
      id:
        type: integer
        format: int64
      name:
        type: string
        example: doggie
```

The rule is case-sensitive, which means a property `name` does not match the string `Name` in the `required` list:

```yaml
schemas:
  Pet:
    type: object
    properties:
      name:
        type: string
    required:
      - Name
```

The rule also accepts composed types as **correct**.

```yaml
schemas:
  Pet:
    type: object
    anyOf:
      - required:
          - id
      - required:
          - name
    properties:
      id:
        type: integer
        format: int64
      name:
        type: string
        example: doggie
```

The rule also looks for a required property in the schemas around the `required` list, such as the other items of an `allOf`.
The following schema is **correct**, because `PetBase` defines `name`:

```yaml
schemas:
  Pet:
    allOf:
      - $ref: '#/components/schemas/PetBase'
      - required:
          - name
```

A `required` list of a property is also **correct** when an `allOf` item of the parent schema defines the names for that property:

```yaml
schemas:
  Pet:
    allOf:
      - $ref: '#/components/schemas/PetBase'
    properties:
      owner:
        required:
          - phone
  PetBase:
    type: object
    properties:
      owner:
        type: object
        properties:
          phone:
            type: string
```

The rule checks the target of a `$ref` on its own.
The following `Named` schema is **incorrect**, even though `Pet` defines `name` through `PetBase`:

```yaml
schemas:
  Pet:
    allOf:
      - $ref: '#/components/schemas/PetBase'
      - $ref: '#/components/schemas/Named'
  Named:
    required:
      - name
```

The rule skips a `required` list under `not`, because there it names the properties that must be absent.

## Related rules

- [no-schema-type-mismatch](./no-schema-type-mismatch.md)
- [no-enum-type-mismatch](./no-enum-type-mismatch.md)
- [no-mixed-number-range-constraints](./no-mixed-number-range-constraints.md)
- [no-invalid-schema-examples](../oas/no-invalid-schema-examples.md)

## Resources

- [Rule source](https://github.com/Redocly/redocly-cli/blob/main/packages/core/src/rules/common/no-required-schema-properties-undefined.ts)
- [Schema docs](https://redocly.com/docs/openapi-visual-reference/schemas/)

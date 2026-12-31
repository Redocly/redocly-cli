---
slug: /docs/cli/rules/oas/no-unresolved-refs
seo:
  title: no-unresolved-refs (CLI v2)
  description: Verify that all $ref references and discriminator mappings resolve in OpenAPI, AsyncAPI, Arazzo, and Overlay descriptions with no-unresolved-refs.
---

# no-unresolved-refs

Ensures that all `$ref` instances in your API descriptions are resolved.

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

| Arazzo | Compatibility |
| ------ | ------------- |
| 1.x    | ✅            |

| Overlay | Compatibility |
| ------- | ------------- |
| 1.x     | ✅            |

The default setting for this rule (in the `spec`, `recommended`, and `minimal` configuration) is `error`.

## API design principles

The `$ref` (reference object) is useful for keeping your OpenAPI descriptions DRY (don't repeat yourself).
But if you make a typo, your `$ref` might not be resolvable.
This rule prevents that from happening.

The rule also checks the values in a discriminator `mapping`:

- A reference, such as `'#/components/schemas/Dog'`, must resolve.
- A schema name, such as `Dog`, must match the name of a schema in `components.schemas`.

File paths in a `$ref` are [case-sensitive on every operating system](../../commands/index.md#case-sensitive-file-paths).
For example, the rule reports `$ref: ./Pet.yaml` when the file is named `pet.yaml`, and the message displays the name to use.

In a schema with an `$id`, a `$ref` resolves against that `$id`, as JSON Schema defines:

- A pointer, such as `#/$defs/Price`, points into the schema with the `$id`.
- A name, such as `#price`, points to the `$anchor` inside that schema.
- A path, such as `menu-item`, points to the schema in the same file whose `$id` is that path relative to the `$id`.

A `$ref` in any other place also points to a schema of the same file when the `$ref` is the `$id` of that schema, such as `https://cafe.example.com/schemas/menu-item`.

The rule reports a pointer to another part of the API description, such as `#/components/schemas/Customer`, because the schema with the `$id` does not hold it.

A `$ref` to a part of a file also finds a schema of another part of that file by its `$id` or its `$anchor` when the file is a schema or an API description.
For example, with `$ref: ./schemas.yaml#/$defs/Order` or `$ref: ./components.yaml#/components/schemas/Order`, a `$ref` in `Order` finds a schema next to `Order`.
The rule can report such a `$ref` when the root of the file has an `$id`, when the part is inside a schema with an `$id` or is itself a `$ref`, and in a file of another structure, such as with `$ref: ./schemas.yaml#/Order`.

## Configuration

| Option   | Type   | Description                                                                                |
| -------- | ------ | ------------------------------------------------------------------------------------------ |
| severity | string | Possible values: `off`, `warn`, `error`. Default `error` (in `recommended` configuration). |

An example configuration:

```yaml
rules:
  no-unresolved-refs: error
```

## Examples

Given this configuration:

```yaml
rules:
  no-unresolved-refs: error
```

Example of an **incorrect** `$ref`:

```yaml
components:
  schemas:
    Car:
      type: object
      properties:
        color:
          type: string
        tires:
          $ref: '#/components/schemas/Tires'
    Tire:
      type: object
      properties:
        name:
          type: string
        size:
          type: string
```

Example of a **correct** `$ref`:

```yaml
components:
  schemas:
    Car:
      type: object
      properties:
        color:
          type: string
        tires:
          $ref: '#/components/schemas/Tire'
    Tire:
      type: object
      properties:
        name:
          type: string
        size:
          type: string
```

## Related rules

- [struct](./struct.md)
- [configurable rules](../configurable-rules.md)
- [no-unused-components](../oas/no-unused-components.md)

## Resources

- [Rule source](https://github.com/Redocly/redocly-cli/blob/v1/packages/core/src/rules/no-unresolved-refs.ts)
- Read our guide on [how to use JSON references ($refs)](https://redocly.com/docs/resources/ref-guide)

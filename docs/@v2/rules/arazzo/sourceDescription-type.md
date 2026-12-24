---
seo:
  description: Check that the type property of an Arazzo Source Description object is a supported type with the sourceDescription-type rule.
---

# sourceDescription-type

The `type` property of the Source Description object, when present, must be a supported type.

| Arazzo | Compatibility |
| ------ | ------------- |
| 1.x    | ✅            |

## Design principles

Arazzo 1.0.x supports either an OpenAPI file or another Arazzo file as the source description.
Arazzo 1.1.0 additionally supports AsyncAPI files as source descriptions.
The `sourceDescription-type` rule makes sure that the type is one of the supported types.

The specification requires only the `name` and the `url` of a source description, so the rule accepts a source description without a `type`.
For such a source description, the `respect` command and the rules that depend on the type read it from the file of the source description.

## Configuration

| Option   | Type   | Description                                             |
| -------- | ------ | ------------------------------------------------------- |
| severity | string | Possible values: `off`, `warn`, `error`. Default `off`. |

An example configuration:

```yaml
rules:
  sourceDescription-type: error
```

## Examples

Given the following configuration:

```yaml
rules:
  sourceDescription-type: error
```

Example of a **correct** `sourceDescriptions` list:

```yaml Correct example
sourceDescriptions:
  - name: museum-api
    type: openapi
    url: ../openapi.yaml
  - name: tickets-from-museum-api
    type: arazzo
    url: museum-tickets.arazzo.yaml
  - name: museum-events-api
    url: ../museum-events.yaml
```

Example of an **incorrect** `sourceDescriptions` list:

```yaml Incorrect example
sourceDescriptions:
  - name: museum-api
    type: swagger
    url: ../openapi.yaml
```

## Related rules

- [sourceDescription-name-unique](./sourceDescription-name-unique.md)

## Resources

- [Rule source](https://github.com/Redocly/redocly-cli/blob/main/packages/core/src/rules/arazzo/sourceDescription-type.ts)

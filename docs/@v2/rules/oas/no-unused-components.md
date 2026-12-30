---
slug: /docs/cli/rules/oas/no-unused-components
seo:
  title: no-unused-components (CLI v2)
  description: Use the no-unused-components rule to verify that every component in an OpenAPI 3.x description is referenced at least once, by $ref or a security requirement.
---

# no-unused-components

Ensures that every component specified in your API description is used at least once.
In this context, "used" means that a component is referenced elsewhere in the API document with `$ref`, or that a `securitySchemes` entry is referenced by name in a `security` requirement object.
In OpenAPI 3.2, a security requirement can also reference the entry by its URI.

| OAS | Compatibility |
| --- | ------------- |
| 2.0 | ❌            |
| 3.0 | ✅            |
| 3.1 | ✅            |
| 3.2 | ✅            |

```mermaid
flowchart TD

Root ==> Components

style Components fill:#codaf9,stroke:#0044d4,stroke-width:5px
```

## API design principles

This rule is intended to help security-focused enterprises prevent data leaks. Components can leak schemas, parameters, and other properties that may be unused in the exposed APIs, but used internally elsewhere.

However, your API document may contain common components used in other APIs.
If that describes your use-case, list those components in the `exceptions` option, or turn this rule off.

## Configuration

| Option     | Type     | Description                                                                                                                                                                          |
| ---------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| severity   | string   | Possible values: `off`, `warn`, `error`. Default `warn` (in `recommended` configuration).                                                                                            |
| exceptions | [string] | List of components that can be unused. Each item is an exact component name, or a regular expression between slashes, for example, `/^Shared/`. Applies to components of every type. |

An example configuration:

```yaml
rules:
  no-unused-components: error
```

To allow some components to be unused, for example, because other APIs use them, list them in `exceptions`:

```yaml
rules:
  no-unused-components:
    severity: error
    exceptions:
      - ErrorResponse
      - /^Shared/
```

To check only some components, use a regular expression that matches all the others.
For example, this configuration reports only the unused components with names that start with `Internal`:

```yaml
rules:
  no-unused-components:
    severity: error
    exceptions:
      - /^(?!Internal)/
```

## Examples

Given this configuration:

```yaml
rules:
  no-unused-components: error
```

Example of **incorrect** components:

```yaml
openapi: 3.1.0
paths:
  /customers:
    $ref: '#/components/pathItems/customers'
components:
  pathItems:
    customers:
      # ...
    dealers:
      # ...
```

> The dealers `PathItem` is an unused component.

Example of **correct** components:

```yaml
openapi: 3.1.0
paths:
  /customers:
    $ref: '#/components/pathItems/customers'
components:
  pathItems:
    customers:
      # ...
```

## Related rules

- [no-unresolved-refs](../common/no-unresolved-refs.md)

## Resources

- [Rule source](https://github.com/Redocly/redocly-cli/blob/main/packages/core/src/rules/oas3/no-unused-components.ts)
- [Components docs](https://redocly.com/docs/openapi-visual-reference/components/)

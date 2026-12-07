---
slug: /docs/cli/rules/oas/security-defined
---

# security-defined

Verifies every operation or global security is defined.

| OAS | Compatibility |
| --- | ------------- |
| 2.0 | ✅            |
| 3.0 | ✅            |
| 3.1 | ✅            |
| 3.2 | ✅            |

## API design principles

"Where are the public APIs?"

Public APIs are all around us, but they generally still require security credentials to measure usage and prevent abuse.

Not defining security credentials is an indication that someone forgot something.
What was it?
Aha!
We're letting you know here.

This is a good rule.
Every API should have security defined.
Even if the API is truly public without any credential required, define the empty security section to let people know you didn't forget.

```yaml
# This API has no security
security: []
```

## Configuration

| Option     | Type                                    | Description                                                                                |
| ---------- | --------------------------------------- | ------------------------------------------------------------------------------------------ |
| severity   | string                                  | Possible values: `off`, `warn`, `error`. Default `error` (in `recommended` configuration). |
| exceptions | [[Exception object](#exception-object)] | List of exceptions from the rule.                                                          |

### Exception object

| Option  | Type     | Description                                                                                 |
| ------- | -------- | ------------------------------------------------------------------------------------------- |
| path    | string   | **REQUIRED.** Excluded path.                                                                |
| methods | [string] | Optional list of operations to exclude. If not provided, the entire path is being excluded. |

An example configuration:

```yaml
rules:
  security-defined: error
```

## Examples

Given this configuration:

```yaml
rules:
  security-defined: error
```

Example of **incorrect** security definition due to mismatching security and security schemes:

```yaml
security:
  - OAuth: []
components:
  securitySchemes:
    JWT:
      type: http
      scheme: bearer
      bearerFormat: JWT
```

Example of **correct** security definition:

```yaml
security:
  - JWT: []
components:
  securitySchemes:
    JWT:
      type: http
      scheme: bearer
      bearerFormat: JWT
```

In OpenAPI 3.2, a security requirement can also name a security scheme by its URI.
The rule resolves the URI relative to the file that holds the security requirement, and reports a URI that does not resolve to a security scheme.
The rule resolves a name that starts with `#`, contains `/`, or ends with `.yaml`, `.yml`, or `.json`.
It does not check a URI of another form, such as a URN, because it cannot resolve it.
Every other name is the name of a component.

```yaml
security:
  - './security.yaml#/components/securitySchemes/JWT': []
```

The undefined-scheme check is also available on its own as
[spec-no-undefined-security-schemes](./spec-no-undefined-security-schemes.md).
The `spec` ruleset enables that rule and disables `security-defined` for OpenAPI 3.x.
The `recommended` rulesets keep `security-defined` enabled and disable the standalone check.
This makes `security-defined` report an undefined scheme only once.

In a future major release, `security-defined` may keep only its security-presence check for OpenAPI 3.x.
The standalone rule would continue to check undefined schemes.
OpenAPI 2.0 and AsyncAPI would retain the existing combined behavior.

## Related rules

- [configurable rules](../configurable-rules.md)
- [no-unused-components](./no-unused-components.md)

## Resources

- [Rule source](https://github.com/Redocly/redocly-cli/blob/main/packages/core/src/rules/common/security-defined.ts)
- [Security docs](https://redocly.com/docs/openapi-visual-reference/security/)
- [Security scheme docs](https://redocly.com/docs/openapi-visual-reference/security-schemes/)

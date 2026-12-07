---
slug: /docs/cli/rules/oas/spec-no-undefined-security-schemes
---

# spec-no-undefined-security-schemes

Checks that every security requirement name matches a declared security scheme.

| OAS | Compatibility |
| --- | ------------- |
| 2.0 | ❌            |
| 3.0 | ✅            |
| 3.1 | ✅            |
| 3.2 | ✅            |

The OpenAPI Specification says: “Each name MUST correspond to a security scheme which is declared in the Security Schemes under the Components Object.”

This rule checks names in root-level and operation-level security requirements.
It also checks requirements in callbacks and webhooks.
An empty security requirement, `{}`, has no names to check.

This rule checks names only.
It does not require an API or operation to define security.
Use [security-defined](./security-defined.md) for that design check.

In OpenAPI 3.2, a security requirement can use a URI to identify a Security Scheme Object.
This rule skips URI-like names that cannot be component names.
It does not resolve those URIs.

The default setting in the `spec` ruleset is `error`.
The rule is off in `recommended` so that `security-defined` reports an undefined scheme only once.

## Examples

Given this configuration:

```yaml
rules:
  spec-no-undefined-security-schemes: error
```

This security requirement is incorrect because `bearerAuth` is not declared:

```yaml
security:
  - bearerAuth: []
components:
  securitySchemes:
    apiKey:
      type: apiKey
      in: header
      name: X-API-Key
```

This security requirement is correct because `components.securitySchemes` defines `apiKey`:

```yaml
security:
  - apiKey: []
components:
  securitySchemes:
    apiKey:
      type: apiKey
      in: header
      name: X-API-Key
```

## Related rules

- [security-defined](./security-defined.md)
- [security-scopes-defined](../common/security-scopes-defined.md)

## Resources

- [Rule source](https://github.com/Redocly/redocly-cli/blob/main/packages/core/src/rules/oas3/spec-no-undefined-security-schemes.ts)
- [Security docs](https://redocly.com/docs/openapi-visual-reference/security/)

---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where the `security-defined`, `security-scopes-defined`, and `no-unused-components` rules did not resolve a security requirement that names a security scheme by its URI in OpenAPI 3.2 descriptions.
The `security-defined` rule reports a URI that does not resolve, `security-scopes-defined` checks the scopes of the scheme that the URI points to, and `no-unused-components` treats that scheme as used.

---
'@redocly/cli': minor
'@redocly/openapi-core': minor
---

Added the `spec-no-undefined-security-schemes` rule for OpenAPI 3.x descriptions.
The rule reports a security requirement that names a security scheme that is not declared in `components.securitySchemes`.

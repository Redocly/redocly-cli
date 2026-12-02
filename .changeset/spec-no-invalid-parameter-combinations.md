---
'@redocly/openapi-core': minor
'@redocly/cli': minor
---

Added the `spec-no-invalid-parameter-combinations` rule for OpenAPI 3.x descriptions.
The rule reports a path parameter without `required: true` or with `{` or `}` in its name, and a parameter or a header that uses `schema` together with `content`, or `example` together with `examples`.

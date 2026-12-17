---
'@redocly/openapi-core': minor
'@redocly/cli': minor
---

Added checks to the `spec-no-invalid-parameter-combinations` rule.
The rule reports a header name that is not a valid HTTP field name and `allowReserved` in a parameter that uses `content` or in a location where the OpenAPI version does not apply it.

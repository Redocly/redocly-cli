---
'@redocly/respect-core': patch
'@redocly/cli': patch
---

Fixed an issue where the response schema check in Respect failed with an `Ajv error` for an OpenAPI 3.0 description that used a boolean `exclusiveMinimum` or `exclusiveMaximum`.
Respect checks the schemas of an OpenAPI 3.0 description as JSON Schema draft 4, as the lint rules do.

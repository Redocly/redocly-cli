---
'@redocly/respect-core': patch
'@redocly/cli': patch
---

Fixed an issue where the response schema check in Respect failed with an `Ajv error` for an OpenAPI 3.0 description that used a boolean `exclusiveMinimum` or `exclusiveMaximum`.
Respect checks the schemas of an OpenAPI 3.0 description as JSON Schema draft 4, as the lint rules do.
An OpenAPI 3.0 description that uses the numeric `exclusiveMinimum` or `exclusiveMaximum` of OpenAPI 3.1 fails the schema check: use the boolean form, or change the description to OpenAPI 3.1.

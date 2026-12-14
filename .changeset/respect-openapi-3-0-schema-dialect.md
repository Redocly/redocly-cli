---
'@redocly/respect-core': patch
'@redocly/cli': patch
---

Fixed an issue where the Respect response schema check failed with `Ajv error` for OpenAPI 3.0 descriptions that used a boolean `exclusiveMinimum` or `exclusiveMaximum`.
If an OpenAPI 3.0 description uses the numeric form of these keywords, use the boolean form or update the description to OpenAPI 3.1.

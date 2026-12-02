---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where the `spec-querystring-parameters` rule did not report a second `in: querystring` parameter of an operation when one of the two was a `$ref`.

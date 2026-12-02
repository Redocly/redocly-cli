---
'@redocly/openapi-core': minor
'@redocly/cli': minor
---

Added two checks to the `spec-querystring-parameters` rule: it now reports a parameter with `in: querystring` that has no `content` field, or that has the `schema`, `style`, `explode`, or `allowReserved` field.

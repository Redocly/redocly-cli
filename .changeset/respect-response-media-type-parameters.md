---
'@redocly/respect-core': patch
'@redocly/cli': patch
---

Fixed an issue where Respect failed the content-type check when the OpenAPI description declared a media type with a parameter, such as `application/json; charset=utf-8`.
For these media types, Respect also skipped the schema check, didn't mask password fields, and left the schema properties out of `--coverage`.

---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where the `struct` rule did not report the `allowReserved` and `allowEmptyValue` fields in a Header Object of an OpenAPI 3.x description, though the specification does not allow them there.

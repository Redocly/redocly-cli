---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where the `struct` rule did not report a `$self` field of an OpenAPI 3.2 description that contained a fragment identifier.

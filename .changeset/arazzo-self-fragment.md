---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where the `struct` rule did not report a `$self` field of an Arazzo 1.1 description that contained a fragment identifier.

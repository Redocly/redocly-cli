---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where the `casing` assertion failed with `_val.match is not a function` on values that are not strings, such as integers in an `enum`.

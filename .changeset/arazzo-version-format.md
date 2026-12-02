---
'@redocly/openapi-core': patch
'@redocly/respect-core': patch
'@redocly/cli': patch
---

Fixed an issue where the `struct` rule did not report an `arazzo` field that was not a version number of the Arazzo specification, such as `1.0.x`.

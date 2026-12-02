---
'@redocly/openapi-core': patch
'@redocly/respect-core': patch
'@redocly/cli': patch
---

Fixed an issue where the `struct` rule did not report an `arazzo` field that was not a version number of the Arazzo specification, such as `1.0.x`.

**Note:** Because `struct` is an error in every ruleset, a description with such a value now fails `lint` and stops a Respect run.
Set the field to a version number, such as `1.0.1` or `1.1.0`.

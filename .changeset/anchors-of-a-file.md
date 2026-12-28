---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where a `$ref` to an `$anchor` was not resolved when other `$ref`s pointed to separate parts of its file.

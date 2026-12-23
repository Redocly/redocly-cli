---
'@redocly/openapi-core': patch
'@redocly/respect-core': patch
'@redocly/cli': patch
---

Fixed an issue where Respect and the `drift` command failed on a schema with an `$id` or an `$anchor` when several `$ref`s pointed to it.

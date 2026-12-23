---
'@redocly/openapi-core': patch
'@redocly/respect-core': patch
'@redocly/cli': patch
---

Fixed an issue where Respect and the `drift` command failed on a schema with an `$id`, an `$anchor`, or a `$dynamicAnchor` when several `$ref`s pointed to it.

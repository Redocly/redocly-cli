---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where `bundle --dereferenced` repeated the `$id`, `$anchor`, and `$dynamicAnchor` of a schema in every copy of the schema.

**Warning:** Unless the output needs them, `bundle --dereferenced` removes the `$id`, `$anchor`, `$dynamicAnchor`, and a `$schema` next to an `$id` from schemas.
To keep them, bundle without `--dereferenced`.

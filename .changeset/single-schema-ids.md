---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where `bundle --dereferenced` repeated the `$id` and the `$anchor` of a schema in every copy of the schema.

**Warning:** `bundle --dereferenced` no longer writes the `$id` and the `$anchor` of schemas.
To keep them, bundle without `--dereferenced`.

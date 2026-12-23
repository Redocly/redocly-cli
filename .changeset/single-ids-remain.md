---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where `bundle --dereferenced` repeated the `$id`, `$anchor`, and `$dynamicAnchor` of a schema in every copy, so a JSON Schema validator could reject the output.

**Warning:** The schemas in the output of `bundle --dereferenced` have no `$id`, `$anchor`, or `$dynamicAnchor`, unless a schema uses `$dynamicRef`.
To keep them, bundle without `--dereferenced`.

---
'@redocly/openapi-core': patch
'@redocly/respect-core': patch
'@redocly/cli': patch
---

Reverted the fix of 2.99.0 for Respect and the `drift` command on an API description that uses `$dynamicRef`.

**Warning:** A run on such a description fails with `resolves to more than one schema` when several `$ref`s point to a schema with an `$id`, an `$anchor`, or a `$dynamicAnchor`.
To keep the run working, replace the `$dynamicRef` with a `$ref`.

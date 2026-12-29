---
'@redocly/openapi-core': patch
'@redocly/respect-core': patch
'@redocly/cli': patch
---

Reverted the fix of 2.99.0 for a schema with a `$dynamicAnchor` in Respect and the `drift` command.

**Warning:** A run of Respect or `drift` fails with `resolves to more than one schema` when several `$ref`s point to a schema with a `$dynamicAnchor`, or when two schemas hold a `$dynamicAnchor` with the same name.
To keep the run working, replace the `$dynamicRef` with a `$ref`, and remove the `$dynamicAnchor`.

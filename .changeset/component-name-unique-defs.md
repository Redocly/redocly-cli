---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where the `component-name-unique` rule reported schemas as not unique when a `$ref` in the root document pointed to them, such as schemas under `$defs` and `definitions`.

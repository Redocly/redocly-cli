---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where the `component-name-unique` rule reported schemas under `$defs` and `definitions` in the root document as not unique.

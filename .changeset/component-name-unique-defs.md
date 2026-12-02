---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed the `component-name-unique` rule reporting schemas under `$defs` and `definitions` of the root document as duplicated components.

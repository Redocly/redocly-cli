---
'@redocly/respect-core': patch
'@redocly/cli': patch
---

Fixed an issue where Respect printed the `format: password` values that a schema declares in `patternProperties`, `additionalProperties`, or `prefixItems`.

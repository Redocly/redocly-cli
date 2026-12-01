---
'@redocly/respect-core': patch
'@redocly/cli': patch
---

Fixed an issue where a digest security scheme ignored the order of `x-security` entries.
The scheme overrode the `Authorization` header set by a later entry, and its first request sent the `Authorization` header set by an earlier entry or by a parameter.

---
'@redocly/respect-core': patch
'@redocly/cli': patch
---

Fixed an issue where a step failed without sending a request when the `url` of its `x-operation` used `$inputs`.

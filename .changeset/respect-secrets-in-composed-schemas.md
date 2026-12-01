---
'@redocly/respect-core': patch
'@redocly/cli': patch
---

Fixed an issue where Respect did not mask a `format: password` value nested under `allOf`, `anyOf`, `oneOf` or array `items`.

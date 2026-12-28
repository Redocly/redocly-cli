---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where the rules that check examples could report a valid example when its schema had an `$id`.

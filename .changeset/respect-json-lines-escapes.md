---
'@redocly/respect-core': patch
'@redocly/cli': patch
---

Fixed an issue where an inserted value with a quote made a JSON Lines request body invalid in Respect.
If you escaped such values by hand, such as `a\"b`, remove the escapes.

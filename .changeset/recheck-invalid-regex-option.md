---
'@redocly/recheck': patch
'@redocly/cli': patch
---

Fixed an issue where the `recheck` command accepted an invalid regular expression in the options of an assertion instead of giving a configuration error.

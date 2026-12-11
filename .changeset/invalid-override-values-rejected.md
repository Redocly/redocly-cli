---
'@redocly/recheck': patch
'@redocly/cli': patch
---

Fixed an issue where the `recheck` command accepted an invalid value in a rule under `recheck.apiDescriptions.rules` instead of giving a configuration error.

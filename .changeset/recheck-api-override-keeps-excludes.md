---
'@redocly/recheck': patch
'@redocly/cli': patch
---

Fixed an issue where a rule under `recheck.apiDescriptions.rules` with `excludes` ignored the `recheck.excludes` patterns.

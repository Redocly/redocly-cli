---
'@redocly/recheck': patch
'@redocly/cli': patch
---

Fixed an issue where an empty pattern in a rule's `appliesTo`, `excludes`, or `exceptions.files` stopped the `recheck` command instead of giving a configuration error.

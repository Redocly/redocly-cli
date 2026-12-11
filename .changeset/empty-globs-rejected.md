---
'@redocly/recheck': patch
'@redocly/cli': patch
---

Fixed an issue where an empty pattern in a rule's `appliesTo`, `excludes`, or `exceptions` stopped the `recheck` command or turned the rule off instead of giving a configuration error.

---
'@redocly/recheck': patch
'@redocly/cli': patch
---

Fixed an issue where the `no-emphasis-as-heading` rule read the characters of its `punctuation` option as regular expression syntax, so a backslash stopped the rule in every file.

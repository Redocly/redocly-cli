---
'@redocly/openapi-core': minor
'@redocly/cli': minor
---

Added the `ignoreCase` and `ignoreSeparators` options to the `component-name-unique` rule.
The rule now reports component names that differ only in the `-`, `_`, and `.` characters, such as `menu-item` and `menu_item`, and with `ignoreCase: true` also names that differ only in letter case.

**Note**: to compare names exactly as before, set `ignoreSeparators: []`.

---
'@redocly/openapi-core': minor
'@redocly/cli': minor
---

Added the `ignoreCase` and `ignoreSeparators` options to the `component-name-unique` rule.
**Warning:** By default, the rule reports names that differ only in the `-`, `_`, and `.` characters, such as `menu-item` and `menu_item`, so descriptions that passed before may fail. To compare the names exactly, set `ignoreSeparators` to `[]`.

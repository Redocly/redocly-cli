---
'@redocly/openapi-core': minor
'@redocly/cli': minor
---

**Breaking**: Updated the `component-name-unique` rule to report names that differ only in the `-`, `_`, and `.` characters, such as `menu-item` and `menu_item`, as not unique.
To compare names with these characters, set the `ignoreSeparators` option to `[]`.
Added the `ignoreCase` option to also report names that differ only in letter case.

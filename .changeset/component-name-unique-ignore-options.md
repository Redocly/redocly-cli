---
'@redocly/openapi-core': minor
'@redocly/cli': minor
---

Added the `ignoreCase` and `ignoreSeparators` options to the `component-name-unique` rule.

**Warning:** The rule now reports names that differ only in the `-`, `_`, and `.` characters. To turn this off, set `ignoreSeparators: []`.

---
'@redocly/cli': patch
---

Fixed an issue where the `bundle` command failed with `Maximum call stack size exceeded` when the YAML output contained a circular reference.
The command now reports the circular reference.

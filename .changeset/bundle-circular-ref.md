---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where the `bundle` command failed with `Maximum call stack size exceeded` on a circular `$ref`, for example, in a specification extension or an `example`.

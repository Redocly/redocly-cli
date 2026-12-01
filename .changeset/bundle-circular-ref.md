---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where the `bundle` command failed with `Maximum call stack size exceeded` when it replaced a `$ref` with a copy of an object that contains the `$ref`, for example in a specification extension or in `example`.
Such a `$ref` now stays in the bundle and points to its target.
When the target is in another file and is not saved to `components`, the command reports an error.

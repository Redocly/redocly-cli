---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where the `bundle` command failed with `Maximum call stack size exceeded` on a circular `$ref` in a specification extension, an `example`, or a path item.
If `bundle` reports `Cannot bundle $ref`, point the `$ref` to a component.

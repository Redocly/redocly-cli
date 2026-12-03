---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where the `bundle` command with the `--dereferenced` option failed to write a recursive description as JSON.
A `$ref` to an object that contains it now stays in the dereferenced bundle.

**Warning**: the YAML output of `bundle --dereferenced` for a recursive description now has such a `$ref` where it had a YAML alias.

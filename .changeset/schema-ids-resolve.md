---
'@redocly/openapi-core': minor
'@redocly/cli': minor
---

Added support for `$id` in schemas: a `$ref` inside a schema with an `$id` resolves against that `$id`, a `$ref` to an `$anchor` finds the anchor of that schema, and a `$ref` that is the `$id` of a schema of the same file points to that schema.
The `bundle` command writes each `$ref` of such a schema as a JSON pointer and leaves the `$id` out of the bundle, so every tool reads the bundle the same way.

**Warning:** If a schema with an `$id` holds a `$ref` to a file, or a pointer such as `#/components/schemas/Order`, write the `$ref` relative to the `$id`, or remove the `$id`.
A bundle no longer holds the `$id` of schemas, so find a schema of a bundle by its JSON pointer.

---
'@redocly/openapi-core': minor
'@redocly/cli': minor
---

A `$ref` inside a schema with an `$id` is now resolved against that `$id`, and a `$ref` to an `$anchor` finds the anchor of that schema.

**Warning:** If a schema with an `$id` holds a `$ref` to a file, or a pointer such as `#/components/schemas/Order`, write the `$ref` relative to the `$id`, or remove the `$id`.

---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where the schemas under `patternProperties` of AsyncAPI and OpenRPC descriptions were not treated as schemas: `lint` did not check them, and `bundle` did not resolve their `$ref`s.

**Warning:** For such a description, `bundle` fails when a `$ref` under `patternProperties` can't be resolved.
Fix the `$ref`, or use `--force` to create the bundle anyway.

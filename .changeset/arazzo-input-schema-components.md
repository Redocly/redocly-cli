---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where `bundle` failed for an Arazzo description when an input schema in another file had a `$ref` to itself.
`bundle` now puts an input schema from another file into `components.inputs` and keeps a `$ref` to it.

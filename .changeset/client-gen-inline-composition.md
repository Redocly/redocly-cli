---
'@redocly/client-generator': patch
'@redocly/cli': patch
---

Fixed the `python`, `go`, `java`, and `php` generators of the `generate-client` command to emit typed models for flattenable inline schema compositions (`allOf` and `$ref` with sibling properties) in properties, array items, parameters, and request or response bodies.

---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where `bundle` gave an invalid name to a component that a `$ref` or a discriminator `mapping` referenced by its `$anchor`.
Fixed an issue where the `no-unused-components` rule reported, and `bundle --remove-unused-components` removed, a component that a `$ref` used by its `$anchor`.

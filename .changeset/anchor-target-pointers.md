---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where `bundle` gave an invalid name, such as `#orderId`, to a component that a `$ref` referenced by its `$anchor`.
Fixed an issue where the `no-unused-components` rule reported, and `bundle --remove-unused-components` removed, a component that a `$ref` used by its `$anchor`.

---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where `bundle` gave an invalid name, such as `#orderId`, to the component of a schema that a `$ref` or a discriminator `mapping` referenced by its `$anchor`.
The component gets the name of the schema instead.
Fixed an issue where the `no-unused-components` rule reported, and `bundle --remove-unused-components` removed, a component that a `$ref` used by its `$anchor`.

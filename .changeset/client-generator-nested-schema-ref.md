---
'@redocly/cli': patch
---

Fixed `generate-client` emitting a type name that does not exist for a `$ref` that points below a component schema, such as `#/components/schemas/Order/properties/customer`.

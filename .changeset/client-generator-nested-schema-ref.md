---
'@redocly/cli': patch
'@redocly/client-generator': patch
---

Fixed `generate-client` emitting a type name that does not exist for a schema `$ref` that does not point at a whole component schema, such as `#/components/schemas/Order/properties/customer`.

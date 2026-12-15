---
'@redocly/client-generator': patch
'@redocly/cli': patch
---

Fixed an issue where the `generate-client` command generated a type that does not exist for a `$ref` to a part of a schema, such as `#/components/schemas/Order/properties/customerName`.

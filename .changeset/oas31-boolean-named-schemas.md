---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where `lint` reported boolean schemas in `components.schemas` and `$defs` of OpenAPI 3.1 and 3.2 descriptions as invalid.

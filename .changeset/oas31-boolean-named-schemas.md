---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where `lint` reported the boolean schemas `true` and `false` in OpenAPI 3.1 and 3.2 descriptions as invalid.

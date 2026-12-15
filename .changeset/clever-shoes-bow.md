---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where the `struct` rule did not check the `x-tagGroups` extension in OpenAPI 3.1 and 3.2 descriptions.

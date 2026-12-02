---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where the `struct` rule did not report an `openapi` field that is not a version number of the OpenAPI specification, such as `3.1.x`.

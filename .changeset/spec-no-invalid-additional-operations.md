---
'@redocly/openapi-core': minor
'@redocly/cli': minor
---

Added the `spec-no-invalid-additionalOperations` rule, which reports an entry in the `additionalOperations` map of an OpenAPI 3.2 path item for a method that has its own field, such as `GET`.

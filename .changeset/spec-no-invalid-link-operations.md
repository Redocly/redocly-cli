---
'@redocly/cli': minor
'@redocly/openapi-core': minor
---

Added the `spec-no-invalid-link-operations` rule for OpenAPI 3.x descriptions.
The rule reports a Link Object that has neither `operationRef` nor `operationId`, has both, or has an `operationId` that does not match any operation in the API description.
The `no-unresolved-refs` rule now also reports a relative `operationRef` that cannot be resolved.

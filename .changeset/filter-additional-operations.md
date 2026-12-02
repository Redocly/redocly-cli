---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where the `filter-in` and `filter-out` decorators with `applyTo: Operation` did not filter the operations under `additionalOperations` in OpenAPI 3.2 descriptions.

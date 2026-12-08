---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where the `struct` and `spec-no-invalid-runtime-expressions` rules did not check a Selector Object used as the `payload` of a request body in Arazzo 1.1 descriptions.

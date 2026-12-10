---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where the configuration linter reported a wrong expected type for a setting that accepts several types when one field of its value was invalid.

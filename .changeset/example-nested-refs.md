---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where `lint` and `bundle` followed the `$ref`s inside an `example` or `externalValue` file, and could send requests to an API without end.

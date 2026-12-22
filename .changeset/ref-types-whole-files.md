---
'@redocly/openapi-core': patch
---

Fixed an issue where `refTypes` in the result of `bundleDocument` had a type for the whole file when a `$ref` used only a part of the file.

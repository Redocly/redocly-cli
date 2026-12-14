---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where the `bundle`, `join`, and `build-docs` commands replaced an `externalValue` that points to a file that is not UTF-8 text, such as an image, with the file contents as broken text.
Fixed an issue where the `bundle`, `join`, and `build-docs` commands inlined a non-UTF-8 example file, such as an image, into `value` as broken text.
The example keeps `externalValue`, with a path relative to the output file.

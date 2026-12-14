---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where the `bundle`, `join`, and `build-docs` commands replaced an `externalValue` that points to a file that is not UTF-8 text, such as an image, with the file contents as broken text.
The example now keeps `externalValue`, with the path to the file relative to the folder of the output file.

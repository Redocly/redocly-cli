---
'@redocly/client-generator': minor
---

Changed `generateClient` to return the generated files instead of writing them.
The paths in `files`, in `collectGeneratedFiles`, and in a custom generator are relative to the folder of the entry file.

**Note:** Pass the name of the entry file as `outputFileName` instead of `output` or `outputPath`, and write the returned `files`.
The result has no `outputPath` and `bytes` fields, and each file has `path` and `content`.

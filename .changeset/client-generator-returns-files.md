---
'@redocly/client-generator': minor
---

Changed `generateClient` to take in-memory inputs and return `{ files, problems, findings, operations }` instead of reading or writing files.
Changed `collectGeneratedFiles` to return `{ files, findings }`.
The paths in `files`, in `collectGeneratedFiles`, and in custom generators are relative to the entry file's folder.

**Warning:** Pass the `bundle` result from `@redocly/openapi-core` as `api` instead of a path, and pass your configuration to `bundle`.
Pass `outputFileName` instead of `output` or `outputPath`, check `problems` for errors before writing `files`, and read `findings` instead of `onFinding`.
Pass setup module text as `setupSource` instead of `setup`, and pass imported custom generators in `customGenerators`.
Read `files` and `findings` from the result of `collectGeneratedFiles` instead of using it as the list of files.
The `config`, `collectSpecData`, `configDir`, `cliOutput`, and `onFinding` options, the `mergeConfig` function, and the `GenerateClientConfig` and `LoadResult` types are removed.

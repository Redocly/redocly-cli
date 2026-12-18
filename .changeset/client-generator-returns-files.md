---
'@redocly/client-generator': minor
---

Changed `generateClient` to take in-memory inputs and return `{ files, problems, findings, operations }` instead of reading or writing files.
The paths in `files`, in `collectGeneratedFiles`, and in custom generators are relative to the entry file's folder.

**Warning:** Pass the `bundle` result from `@redocly/openapi-core` as `api` instead of a path, and pass your configuration to `bundle`.
Pass `outputFileName` instead of `output` or `outputPath`, check `problems` for errors before writing `files`, and read `findings` instead of `onFinding`.
Pass setup module text as `setupSource` instead of `setup`, and pass imported custom generators in `customGenerators`.
Run `collectGeneratedFiles` inside `collectFindings` to get warnings.
The `config`, `collectSpecData`, `configDir`, `cliOutput`, and `onFinding` options, the `mergeConfig` function, and the `GenerateClientConfig` and `LoadResult` types are removed.

---
'@redocly/platform-integration': patch
'@redocly/openapi-core': patch
---

Updated @redocly/config to v0.91.1.

**Warning:** `grpc.importPaths` in `redocly.yaml` must be a list of folders.
A single string, such as `importPaths: protos`, is now a configuration error.
Change it to a list, such as `importPaths: [protos]`.

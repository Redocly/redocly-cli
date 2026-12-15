---
'@redocly/client-generator': patch
'@redocly/cli': patch
---

Fixed an issue where the `generate-client` command left out a `trace` operation, a `query` operation, or an operation in `additionalOperations` without a warning.

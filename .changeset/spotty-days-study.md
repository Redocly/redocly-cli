---
'@redocly/client-generator': patch
'@redocly/cli': patch
---

Fixed an issue where the `generate-client` command failed on a schema with `const: null`.
The generated client now uses the `null` type for such a schema.

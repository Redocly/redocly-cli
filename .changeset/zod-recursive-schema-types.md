---
'@redocly/client-generator': patch
'@redocly/cli': patch
---

Fixed the `zod` generator of the `generate-client` command: the generated module now passes `tsc` when a schema refers to itself, directly or through other schemas.

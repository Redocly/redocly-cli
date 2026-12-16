---
'@redocly/client-generator': patch
'@redocly/cli': patch
---

Fixed the `zod` generator of the `generate-client` command.
The generated module passes `tsc` when a schema refers to itself, directly or through other schemas.

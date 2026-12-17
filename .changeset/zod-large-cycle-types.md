---
'@redocly/client-generator': patch
'@redocly/cli': patch
---

Fixed an issue where the `zod` module of the `generate-client` command did not pass `tsc` for large or deeply nested schemas.
Each reference now has the type of the TypeScript client, so the `zod` generator also selects the `typescript` generator.

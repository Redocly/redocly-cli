---
'@redocly/client-generator': minor
'@redocly/cli': minor
---

Changed the `zod` generator of the `generate-client` command to import zod from `zod/v4`, so the generated schemas use the zod 4 API with zod 4 and with zod 3.25.
Zod versions earlier than 3.25 are no longer supported.

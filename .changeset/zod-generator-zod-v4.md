---
'@redocly/client-generator': minor
'@redocly/cli': minor
---

Changed the `zod` generator of the experimental `generate-client` command to generate zod 4 schemas only.
The generated module now imports zod from `zod/v4`.

**Note:** Update zod to version 4.6.6 or later before you generate the client again.

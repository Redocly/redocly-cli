---
'@redocly/client-generator': patch
'@redocly/cli': patch
---

Improved the `zod` generator of the `generate-client` command: schemas that refer to themselves keep their full types, so `z.infer` matches the generated client type.

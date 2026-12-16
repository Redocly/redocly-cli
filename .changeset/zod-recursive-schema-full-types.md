---
'@redocly/client-generator': patch
'@redocly/cli': patch
---

Changed the `zod` generator of the `generate-client` command: a schema that refers only to itself in a property keeps its full type, so `z.infer` matches the generated client type.

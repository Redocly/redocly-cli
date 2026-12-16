---
'@redocly/client-generator': patch
'@redocly/cli': patch
---

Improved the `zod` generator of the `generate-client` command: schemas that refer to themselves keep their full types, so `z.infer` matches the generated client type.
Only a cycle with no object property in it, for example a union that has an array of itself, has its closing reference inferred as `unknown`.

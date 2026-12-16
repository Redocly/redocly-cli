---
'@redocly/client-generator': patch
'@redocly/cli': patch
---

Fixed the `zod` generator of the `generate-client` command.
The generated module passes `tsc` when a schema refers to itself, directly or through other schemas.
Such schemas keep their full types, so `z.infer` matches the generated client type.
Only a cycle with no object property in it, for example a union that has an array of itself, has its closing reference inferred as `unknown`.

---
'@redocly/client-generator': patch
'@redocly/cli': patch
---

Fixed the `zod` generator of the `generate-client` command.
The generated module passes `tsc` when a schema refers to itself, directly or through other schemas.
In such a schema, the property that closes the cycle is inferred as `unknown`, so `z.infer` of the schema does not match the generated client type.

---
'@redocly/client-generator': patch
'@redocly/cli': patch
---

Fixed an issue where the `zod` module of the `generate-client` command did not pass `tsc` for long chains of references or large cycles.
Each reference now has the type of the TypeScript client, so the `zod` generator also selects the `typescript` generator and writes the client.
With `--date-type Date`, `z.infer` gives `Date` for a date in a referenced schema, while the schema parses the string.

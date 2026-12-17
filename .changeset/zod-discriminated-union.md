---
'@redocly/client-generator': patch
'@redocly/cli': patch
---

Improved the `zod` generator of the `generate-client` command to report only the failing fields of the matching member when a discriminated union fails validation.

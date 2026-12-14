---
'@redocly/client-generator': patch
'@redocly/cli': patch
---

Fixed an issue where the `generate-client` command failed with the `Cannot resolve $ref` error on a percent-encoded `$ref`.

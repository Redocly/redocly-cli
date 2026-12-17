---
'@redocly/cli': patch
---

Fixed an issue where the `generate-client` command overwrote a file of one API with a different file of another API in the same folder.
The command fails with `Two APIs write to the same path` and names both APIs.

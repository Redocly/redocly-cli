---
'@redocly/cli': patch
---

Fixed an issue where the `generate-client` command overwrote a file of one API with a different file of another API in the same folder.

**Warning:** Such a run fails with the `Two APIs write to the same path` error.
To fix the error, set the `clientOutput` of one API to another folder.

---
'@redocly/client-generator': patch
'@redocly/cli': patch
---

Fixed an issue where the `zod` module of the `generate-client` command did not pass `tsc` when schemas nested many objects or referred to each other in a large cycle.

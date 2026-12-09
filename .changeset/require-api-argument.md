---
'@redocly/cli': minor
---

Made the `api` argument required in the `build-docs`, `stats`, `score`, and `scorecard-classic` commands.

**Warning:** These commands now fail without the argument. Pass an API alias or path, for example `redocly build-docs <api>`.

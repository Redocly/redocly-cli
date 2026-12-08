---
'@redocly/cli': minor
---

Added `errorCode` to the `ndjson` line of an API that the experimental `score` command can't score, so a program can tell a missing file, a parse error, an unsupported description, a `$ref` that doesn't resolve, and a configuration error apart.

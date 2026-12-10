---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where commands printed `unknown format "uri" ignored in schema` for a `redocly.yaml` file with a rule object under `recheck.rules`.

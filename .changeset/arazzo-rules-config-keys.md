---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where the `lint` command failed when the configuration had only `arazzo1_1Rules`.
Corrected the error message about plugin rules to name the `arazzo1` key instead of `arazzo`.

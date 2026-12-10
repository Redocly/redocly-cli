---
'@redocly/cli': patch
---

Fixed an issue where the `stats` command counted an API description with a `$ref` that didn't resolve, leaving out the target of that `$ref`.
The command now fails with an error that shows each such `$ref`.

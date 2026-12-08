---
'@redocly/cli': patch
---

Fixed an issue where the experimental `score` command scored an API description with a `$ref` that doesn't resolve, leaving out the target of that `$ref`.
The command now fails with an error that names each such `$ref`.

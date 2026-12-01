---
'@redocly/cli': patch
---

Fixed an issue where the `stats`, `inspect-node-types`, `join`, and `split` commands displayed an unexpected error with a stack trace instead of a parse error when an API description had invalid YAML.

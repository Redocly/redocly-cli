---
'@redocly/cli': patch
---

Fixed an issue where the experimental `score` command stopped with an error on a schema property that is a boolean schema, such as `metadata: true`.

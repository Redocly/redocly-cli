---
'@redocly/cli': patch
---

Fixed an issue where the experimental `score` command counted constraint keywords instead of the schema properties that have a constraint, so a `constraint` recommendation could have a `count` of `0`.

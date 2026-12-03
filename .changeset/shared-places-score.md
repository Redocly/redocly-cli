---
'@redocly/cli': patch
---

Fixed an issue where recommendations from the experimental `score` command counted a shared property, parameter, request body, or response once for each operation, and where the `constraint` count missed properties without a constraint.

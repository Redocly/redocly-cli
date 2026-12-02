---
'@redocly/cli': patch
---

Fixed an issue where the experimental `score` command counted a shared schema property, parameter, request body, or response once for every operation that uses it in the `count` of a recommendation.

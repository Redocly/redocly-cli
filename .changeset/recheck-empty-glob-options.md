---
'@redocly/recheck': patch
'@redocly/cli': patch
---

Fixed an issue where an empty pattern in `ignoredTargets` of `link-fragments` or in `schemas[].files` of `front-matter` stopped the rule in every file instead of giving a configuration error.

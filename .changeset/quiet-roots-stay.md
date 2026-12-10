---
'@redocly/recheck': patch
'@redocly/cli': patch
---

Fixed an issue where the `link-fragments` rule with `crossFile: true` checked link targets outside the current directory.

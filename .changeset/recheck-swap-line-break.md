---
'@redocly/recheck': patch
'@redocly/cli': patch
---

Fixed an issue where the `recheck` command with `--fix` replaced only the first line of a `swap` match that spans a line break.

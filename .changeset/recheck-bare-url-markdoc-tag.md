---
'@redocly/recheck': patch
'@redocly/cli': patch
---

Fixed an issue where the `recheck` command with `--fix` broke a Markdoc tag that directly followed a bare URL.

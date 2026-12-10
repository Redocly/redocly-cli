---
'@redocly/recheck': patch
'@redocly/cli': patch
---

Fixed an issue where the `recheck` command gave different results from different working directories, because it resolved the paths and file globs of the `recheck` block from the working directory.

**Note:** Write the paths and file globs of the `recheck` block relative to `redocly.yaml`.

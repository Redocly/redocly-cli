---
'@redocly/recheck': patch
'@redocly/cli': patch
---

Fixed an issue where the `recheck` command read files outside the project root through a `tagsFile`, a `schemaFile`, a `dictionary`, a link or image target, the baseline file, or a symbolic link.

**Note:** Move a `tagsFile`, a `schemaFile`, a `dictionary`, or a `rootDir` that is outside the folder of `redocly.yaml` into that folder.
A baseline with findings for link targets outside the project root is stale, so run `redocly recheck --generate-baseline` again.

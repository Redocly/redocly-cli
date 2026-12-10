---
'@redocly/recheck': patch
'@redocly/cli': patch
---

Fixed an issue where the `recheck` command with `--fix` replaced the text of an HTML comment with dots when it fixed a `no-missing-space-closed-atx` or `no-reversed-links` finding.

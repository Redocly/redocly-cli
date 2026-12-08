---
'@redocly/cli': patch
---

Fixed an issue where commands failed with `An unexpected error occurred` and a stack trace for a repeated or dotted `--config` option. 
For example, `--config.rules.struct=off`.

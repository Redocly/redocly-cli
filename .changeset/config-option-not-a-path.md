---
'@redocly/cli': patch
---

Fixed an issue where the commands displayed an unexpected error with a stack trace when the `--config` option was repeated or written with a dot, such as `--config.rules.struct=off`.

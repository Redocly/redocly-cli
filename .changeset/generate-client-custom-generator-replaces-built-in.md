---
'@redocly/cli': patch
---

Changed the `generate-client` command to run a custom generator in place of the built-in generator with the same name when the `generators` list has both.
The command reports the replacement as a warning.

---
'@redocly/cli': patch
---

Fixed an issue where the experimental `generate-client` command did not find a custom generator package that was installed in the project.
The command also accepts a generator path without `./`.

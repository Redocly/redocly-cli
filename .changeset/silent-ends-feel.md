---
'@redocly/respect-core': patch
'@redocly/cli': patch
---

Fixed an issue where an Arazzo description loaded from a URL could make Respect send any local file with `$file()`, although a `$ref` in such a description can't reach local files.

**Warning:** In an Arazzo description loaded from a URL, a step that uses `$file()` fails.
To send a file, run a local copy of the description.

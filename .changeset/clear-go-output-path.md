---
'@redocly/cli': patch
---

Improved the error of the experimental `generate-client` command for an `--output` path that does not end in `.ts`.
The message says that the `python`, `go`, `php`, and `java` generators write a file with their own extension beside that path.

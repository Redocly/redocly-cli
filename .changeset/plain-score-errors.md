---
'@redocly/cli': patch
---

Clarified the errors of the experimental `score` command: an empty file, a file that isn't an API description, and a description other than OpenAPI 3.x get a plain sentence, and the paths in the errors are relative to the working directory.

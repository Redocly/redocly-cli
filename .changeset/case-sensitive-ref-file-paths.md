---
'@redocly/openapi-core': minor
'@redocly/cli': minor
---

**Breaking**: Updated Redocly CLI to treat file paths as case-sensitive on every operating system, as Linux does.
A path whose letter case differs from the name on disk fails on macOS and Windows, and the error message displays the name to use.
Write each path in the letter case of the file on disk, and name the configuration file `redocly.yaml`.

---
'@redocly/openapi-core': minor
'@redocly/cli': minor
---

Updated Redocly CLI to treat file paths as case-sensitive on every operating system, as Linux does.
**Warning:** A path whose letter case differs from the name on disk now fails on macOS and Windows too, and the error message displays the name to use.
Check the letter case of your file paths, and name the configuration file `redocly.yaml`.

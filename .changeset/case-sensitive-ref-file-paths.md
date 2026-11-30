---
'@redocly/openapi-core': minor
'@redocly/cli': minor
---

Changed file paths to be case-sensitive on every operating system, so a path that fails on Linux now fails on macOS and Windows too.

**Warning:** A path whose letter case differs from the name on disk now fails on macOS and Windows; write it as on disk, and name the configuration file `redocly.yaml`.

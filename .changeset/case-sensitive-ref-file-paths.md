---
'@redocly/openapi-core': minor
'@redocly/cli': minor
---

Updated Redocly CLI to treat `$ref` file paths as case-sensitive on every operating system, as Linux does.
**Warning:** A `$ref` path whose letter case differs from the name on disk fails on macOS and Windows too, and the error message displays the name to use.
A configuration file named in another letter case, such as `Redocly.yaml`, is ignored with a warning.
Check the letter case of your `$ref` paths, and name the configuration file `redocly.yaml`.

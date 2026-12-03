---
'@redocly/respect-core': minor
'@redocly/cli': minor
---

Added an experimental `--coverage` option to the `respect` command, which displays how much of each OpenAPI source description the executed steps covered.
Use it with `--verbose` to list what no step covered, or with `--json-output` to save the coverage in the JSON logs.

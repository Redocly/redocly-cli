---
'@redocly/openapi-core': minor
'@redocly/cli': minor
---

Relative file paths in a config file included with `$ref` are now resolved from that file instead of from the root `redocly.yaml`.

**Warning:** If a config file included with `$ref` is in another folder than the root `redocly.yaml`, rewrite its paths relative to that file.

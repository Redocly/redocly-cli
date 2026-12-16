---
'@redocly/openapi-core': minor
'@redocly/cli': minor
---

Relative file paths in a config file included with `$ref` are now resolved from that file instead of from the root `redocly.yaml`.
The file options of the built-in decorators and preprocessors in a config file listed in `extends` are resolved from that file too.

**Warning:** If a config file included with `$ref` or listed in `extends` is in another folder than the root `redocly.yaml`, rewrite its paths relative to that file.

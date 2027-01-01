---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where the `bundle` command with the `--dereferenced` option dropped the properties of a referenced schema when the `$ref` had sibling `properties`.

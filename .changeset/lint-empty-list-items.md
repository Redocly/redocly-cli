---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where `lint` stopped with an error on an empty item in `servers` or `tags`, a tag without a name, an empty server variable, or a server variable `enum` that is not a list, instead of reporting it.

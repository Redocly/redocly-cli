---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where `lint` stopped with an error on an empty item in `servers` or `tags`, instead of reporting it.

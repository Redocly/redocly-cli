---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where the `lint` command didn't check the references to an Arazzo source description without a `type`.

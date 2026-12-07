---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where `lint` and `respect` reported a defined output as not defined when punctuation followed the reference, such as `$steps.create.outputs.id)` or `$steps.create.outputs.id==1`.

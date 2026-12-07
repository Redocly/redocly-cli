---
'@redocly/openapi-core': patch
'@redocly/respect-core': patch
'@redocly/cli': patch
---

Fixed an issue where `lint` reported false `outputs-defined` errors and `respect` didn't run an Arazzo description when punctuation followed a reference to a defined output, such as `$steps.create.outputs.id)` or `$steps.create.outputs.id==1`, or when the name of the output contained a dot.

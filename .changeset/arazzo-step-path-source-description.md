---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where the `spec-sourceDescriptions-defined` rule did not report an `operationPath` or a `channelPath` of an Arazzo step that didn't reference a source description.
For example, `channelPath: orderReady`.

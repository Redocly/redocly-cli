---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where the `spec-sourceDescriptions-defined` rule did not report an `operationPath` or a `channelPath` of an Arazzo step that references no source description, such as `channelPath: orderReady`.
The Arazzo specification requires a runtime expression that identifies the source description, such as `{$sourceDescriptions.<name>.url}#/channels/orderReady`.

---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where the `spec-step-operationId-resolved` rule did not report a step of an Arazzo description whose `operationId` was not defined in a source description with the `asyncapi` type.
To check that, `lint` loads the AsyncAPI source descriptions of an Arazzo description.

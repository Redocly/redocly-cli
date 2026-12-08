---
'@redocly/openapi-core': patch
'@redocly/cli': patch
'@redocly/respect-core': patch
---

Fixed an issue where the `spec-step-operationId-resolved` rule did not report a step with a plain `operationId` in an Arazzo description that defined several non-`arazzo` source descriptions.
Use the `$sourceDescriptions.<name>.<operationId>` form in such a description.

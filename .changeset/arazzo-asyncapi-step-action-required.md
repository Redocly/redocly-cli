---
'@redocly/openapi-core': minor
'@redocly/cli': minor
---

Added a check to the `spec-step-action-asyncapi` rule: it reports a step of an Arazzo 1.1 description that calls an AsyncAPI operation by `operationId` and has no `action` field.

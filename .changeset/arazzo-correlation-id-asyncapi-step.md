---
'@redocly/openapi-core': minor
'@redocly/cli': minor
---

Added a check to the `spec-step-correlationId-receive` rule: it reports the `correlationId` field of a step of an Arazzo 1.1 description that calls an OpenAPI operation or runs a workflow, because the field applies only to AsyncAPI steps.

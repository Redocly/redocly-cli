---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where the `spec-step-correlationId-receive` rule reported a step of an Arazzo 1.0 description.
The `struct` rule already reports a `correlationId` there, because the field was added in Arazzo 1.1.

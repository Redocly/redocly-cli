---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where the `spec-step-correlationId-receive` rule reported a `correlationId` in an Arazzo 1.0 step that the `struct` rule already reported.

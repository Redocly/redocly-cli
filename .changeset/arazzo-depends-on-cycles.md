---
'@redocly/openapi-core': minor
'@redocly/cli': minor
---

Added a check for cycles to the `workflow-dependsOn` and `spec-step-dependsOn-defined` rules.
The rules report Arazzo workflows and steps that depend on each other and can never run.

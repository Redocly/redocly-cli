---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where the `spec-step-dependsOn-defined` rule reported a step behind a `$ref` as not defined.
The rule names the workflow in the message about a step that is not defined in it.

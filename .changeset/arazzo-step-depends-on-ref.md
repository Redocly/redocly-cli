---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where the `spec-step-dependsOn-defined` rule reported a step behind a `$ref` as not defined.

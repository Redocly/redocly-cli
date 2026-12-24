---
'@redocly/openapi-core': minor
'@redocly/cli': minor
---

Added the `no-dependsOn-cycles` rule for Arazzo descriptions.
The rule reports workflows and steps that depend on each other and can never run.
Existing descriptions with such cycles fail `lint`, and Respect doesn't run them.

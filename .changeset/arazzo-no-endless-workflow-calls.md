---
'@redocly/openapi-core': minor
'@redocly/cli': minor
---

Added the `no-endless-workflow-calls` rule for Arazzo descriptions.
The rule reports workflows whose first steps call each other, because no step can ever complete.

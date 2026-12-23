---
'@redocly/respect-core': patch
'@redocly/cli': patch
---

Fixed an issue where Respect removed the workflow inputs that the inputs schema declares inside `allOf`, `anyOf`, `oneOf`, `if`, `then`, `else`, `dependentSchemas`, or `additionalProperties`, so steps ran without these values.

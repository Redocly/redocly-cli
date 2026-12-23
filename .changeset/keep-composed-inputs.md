---
'@redocly/respect-core': patch
'@redocly/cli': patch
---

Fixed an issue where Respect removed the workflow inputs that the inputs schema declares inside `allOf`, `anyOf`, `oneOf`, `if`, `then`, `else`, or `dependentSchemas`, so steps ran without these values.

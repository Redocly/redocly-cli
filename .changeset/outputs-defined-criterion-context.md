---
'@redocly/openapi-core': patch
'@redocly/respect-core': patch
'@redocly/cli': patch
---

Fixed an issue where the `outputs-defined` rule did not check the `context` of a criterion for references to a step, a workflow, or an output that is not defined.

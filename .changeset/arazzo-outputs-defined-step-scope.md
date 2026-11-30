---
'@redocly/openapi-core': patch
'@redocly/respect-core': patch
'@redocly/cli': patch
---

Fixed an issue where `lint` reported false `outputs-defined` errors and `respect` didn't run an Arazzo description when two workflows had steps with the same `stepId`.
Two workflows can use the same `stepId` without false errors, and the rule reports a reference to a step of another workflow.

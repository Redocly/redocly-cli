---
'@redocly/respect-core': patch
---

Fixed an issue where a run with the `skipLint` option treated a criterion of an unsupported type, such as `xpath`, as passed.
The step fails instead, also when the criterion belongs to one of its success or failure actions.

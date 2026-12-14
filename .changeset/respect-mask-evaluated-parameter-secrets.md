---
'@redocly/respect-core': patch
'@redocly/cli': patch
---

Fixed an issue where Respect did not mask a `format: password` parameter whose value is a runtime expression, such as `$steps.login.outputs.token`.

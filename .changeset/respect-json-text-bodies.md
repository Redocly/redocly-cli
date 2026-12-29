---
'@redocly/respect-core': patch
'@redocly/cli': patch
---

Fixed an issue where Respect sent a JSON request body written as text in a step, such as `{"id": {$inputs.id}}`, as a JSON string.

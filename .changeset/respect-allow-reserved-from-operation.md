---
'@redocly/respect-core': patch
'@redocly/cli': patch
---

Fixed an issue where Respect did not apply `allowReserved` from the OpenAPI description to a parameter whose value a step sets.

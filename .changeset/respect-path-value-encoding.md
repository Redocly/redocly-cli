---
'@redocly/respect-core': patch
'@redocly/cli': patch
---

Fixed the encoding of parameter values in Respect.
Path parameter values are percent-encoded, and `allowReserved` from the OpenAPI description applies to the values that a step sets.
`x-allowReserved` of a reusable parameter is no longer ignored.

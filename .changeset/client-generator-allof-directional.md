---
"@redocly/client-generator": patch
"@redocly/cli": patch
---

Fixed `generate-client` keeping `readOnly` properties in a request body, and `writeOnly` properties in a response, when the body is an inline `allOf` that contains a `$ref`.

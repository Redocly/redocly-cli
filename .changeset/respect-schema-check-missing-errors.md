---
'@redocly/respect-core': patch
'@redocly/cli': patch
---

Fixed an issue where the response schema check in Respect left out some errors or failed with a `Cannot read properties of null` error.
The response schema and header checks print each message once and shorten a failing value that takes many lines.

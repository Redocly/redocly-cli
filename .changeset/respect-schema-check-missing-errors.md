---
'@redocly/respect-core': patch
'@redocly/cli': patch
---

Fixed an issue where the response schema check in Respect left out some errors or failed with a `Cannot read properties of null` error.
Updated the response schema and header checks to print each message once and to shorten a failing value that takes many lines.

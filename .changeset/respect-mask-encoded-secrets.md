---
'@redocly/respect-core': patch
'@redocly/cli': patch
---

Fixed an issue where Respect did not mask a secret in the request URL when the secret contained `*`, or a space together with `!`, `'`, `(`, or `)`.

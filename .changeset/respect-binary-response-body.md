---
'@redocly/respect-core': patch
'@redocly/cli': patch
---

Fixed an issue where the response schema check in Respect failed with `type must be string` for a binary response body.
For example, the check failed on an `image/png` image described with `type: string` and `format: binary`.

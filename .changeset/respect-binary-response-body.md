---
'@redocly/respect-core': patch
'@redocly/cli': patch
---

Fixed an issue where the response schema check in Respect failed with `type must be string` for a binary response body, such as an `image/png` image described with `type: string` and `format: binary`.

---
'@redocly/respect-core': patch
'@redocly/cli': patch
---

Fixed an issue where Respect cut off `--input` and `--server` values, and values in a `Cookie` header parameter, at the second `=` character, such as the padding of a base64 token.

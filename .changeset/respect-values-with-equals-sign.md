---
'@redocly/respect-core': patch
'@redocly/cli': patch
---

Fixed an issue where Respect cut off `--input` and `--server` values, and values in a `Cookie` header parameter, at the second `=` character, such as in a base64 token or a URL with a query string.

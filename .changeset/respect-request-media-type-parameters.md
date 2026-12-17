---
'@redocly/respect-core': patch
'@redocly/cli': patch
---

Fixed an issue where Respect sent a JSON request body as `[object Object]` when the request content type had a parameter, such as `application/json; charset=utf-8`.
With such content types, Respect also sent `multipart/form-data` files as text, split `application/x-www-form-urlencoded` input values at `&`, and didn't mask passwords in the `--verbose` output.

---
'@redocly/respect-core': patch
'@redocly/cli': patch
---

Fixed an issue where Respect mishandled a request body when its content type had a parameter, such as `application/json; charset=utf-8`.
A JSON body was sent as `[object Object]` and its password fields were not masked, files in a `multipart/form-data` body were sent as text, and values inserted into an `application/x-www-form-urlencoded` string payload were not encoded.

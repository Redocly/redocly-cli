---
'@redocly/respect-core': patch
'@redocly/cli': patch
---

Fixed `respect` losing values in `application/x-www-form-urlencoded` request bodies: repeated names in a string payload are all sent, and array fields are sent once per item instead of comma-joined.

---
'@redocly/respect-core': patch
'@redocly/cli': patch
---

Fixed an issue where Respect lost values in `application/x-www-form-urlencoded` request bodies: all values of a repeated name in a string payload are sent, an array field is sent once per item instead of comma-joined, and a nested object is sent as JSON instead of `[object Object]`.

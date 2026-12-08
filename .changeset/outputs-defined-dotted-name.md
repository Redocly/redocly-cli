---
'@redocly/openapi-core': patch
'@redocly/respect-core': patch
'@redocly/cli': patch
---

Fixed an issue where `lint` reported an output whose name contains a dot, such as `order.status`, as not defined, and `respect` failed to read its value.

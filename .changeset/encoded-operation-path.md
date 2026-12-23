---
'@redocly/respect-core': patch
'@redocly/cli': patch
---

Fixed an issue where Respect didn't find the operation of an `operationPath` with percent-encoded characters, such as `%7BorderId%7D` for `{orderId}`.

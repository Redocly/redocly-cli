---
'@redocly/respect-core': patch
'@redocly/cli': patch
---

Fixed an issue where Respect rejected an Arazzo description when its URL or file name didn't end with `.yaml`, `.yml`, or `.json`, such as a URL with a query string.

---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where a `$ref` to a URL that couldn't be loaded reported only `fetch failed`.
The error now names the URL and the cause, such as a refused connection.

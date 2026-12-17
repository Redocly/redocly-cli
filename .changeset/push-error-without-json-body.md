---
'@redocly/platform-integration': patch
'@redocly/cli': patch
---

Fixed an issue where the `push` and `push-status` commands displayed a JSON parse error instead of the HTTP status when Reunite answered with an error page that is not JSON, such as a `502 Bad Gateway` page.

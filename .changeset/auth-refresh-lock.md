---
'@redocly/platform-integration': patch
'@redocly/cli': patch
---

Fixed an issue where two processes that refreshed the same login at once could both end the session, so the user had to log in again.
Processes that share the credentials file now refresh the token one at a time.

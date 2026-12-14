---
'@redocly/platform-integration': patch
'@redocly/cli': patch
---

Fixed an issue where a session check that could not reach Redocly still refreshed the access token.
The token is now refreshed only when Redocly rejects it.

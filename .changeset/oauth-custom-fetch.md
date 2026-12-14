---
'@redocly/platform-integration': minor
---

Added an optional `fetch` argument to `RedoclyOAuthClient` and `RedoclyOAuthDeviceFlow`.
Pass it to send the login and token requests through your own HTTP client, for example to use its proxy and certificate settings.

---
'@redocly/platform-integration': minor
---

Added an optional `fetch` argument to `RedoclyOAuthClient`, `RedoclyOAuthDeviceFlow`, and `PlatformApiClient`, and an optional `fetch` parameter to `fetchRemoteScorecardAndPlugins`.
Pass it to send the login, token, and scorecard requests through your own HTTP client, for example to use its proxy and certificate settings.

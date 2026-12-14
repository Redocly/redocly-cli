---
'@redocly/platform-integration': patch
'@redocly/cli': patch
---

Fixed an issue where `getPlatformUrl` ignored `scorecardClassic.fromProjectUrl`, so a project outside the US region resolved to the US platform.

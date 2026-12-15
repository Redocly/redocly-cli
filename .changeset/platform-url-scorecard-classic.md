---
'@redocly/platform-integration': patch
'@redocly/cli': patch
---

Fixed an issue where `getPlatformUrl`, and with it the `login`, `project`, and `scorecard-classic` commands, ignored `scorecardClassic.fromProjectUrl`, so a project outside the US region resolved to the US platform.
`scorecard-classic` also logs in to the platform of the `--project-url` project when no `residency` is configured.

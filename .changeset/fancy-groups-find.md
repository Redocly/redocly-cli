---
'@redocly/platform-integration': patch
'@redocly/cli': patch
---

Fixed an issue where the `login` and `scorecard-classic` commands with the `--verbose` option printed `undefined` instead of the reason why the login failed.

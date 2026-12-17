---
'@redocly/cli': patch
---

Fixed an issue where the experimental `generate-client` command crashed when `serverUrl` or `clientOutput` in `redocly.yaml` was not a string.
The command uses the default value.

---
'@redocly/recheck': patch
'@redocly/cli': patch
---

Fixed an issue where the `recheck` command did not validate the `assertions` of a rule under `recheck.apiDescriptions.rules` and did not merge them with the assertions of the rule.

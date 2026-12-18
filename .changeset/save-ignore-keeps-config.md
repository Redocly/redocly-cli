---
'@redocly/openapi-core': patch
---

Fixed an issue where a `Config` instance failed to lint after its `saveIgnore` method wrote the ignore file.
The `addIgnore` method accepts a problem that has only the `ruleId` and `location` fields.

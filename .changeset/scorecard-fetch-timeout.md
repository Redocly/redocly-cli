---
'@redocly/platform-integration': patch
'@redocly/cli': patch
---

Fixed an issue where fetching a remote scorecard or its plugins could wait without limit when Redocly did not answer.
A plugins download that does not finish in 30 seconds is skipped, and the scorecard runs without the plugins.

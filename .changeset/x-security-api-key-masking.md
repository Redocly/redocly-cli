---
'@redocly/respect-core': patch
'@redocly/cli': patch
---

Fixed an issue where Respect printed the value of an `x-security` `apiKey` scheme unmasked in the `--verbose` output and in the JSON and HAR logs.

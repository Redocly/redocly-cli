---
'@redocly/respect-core': patch
'@redocly/cli': patch
---

Fixed an issue where the `generate-arazzo` command wrote an `operationPath` that Respect could not resolve for an operation without an `operationId` when its path had several segments.

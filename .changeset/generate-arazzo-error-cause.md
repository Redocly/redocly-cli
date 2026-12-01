---
'@redocly/cli': patch
---

Fixed an issue where `generate-arazzo` replaced every failure with a generic message, so a missing description, invalid YAML, a permission error, or an unexpected exception did not show its cause.

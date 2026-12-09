---
'@redocly/openapi-core': minor
'@redocly/cli': minor
---

Added the `spec-no-invalid-jsonpath-expressions` rule for Arazzo descriptions.
It reports a JSONPath expression that does not follow the RFC 9535 syntax in the `condition` of a criterion, in the `selector` of a selector object, and in the `target` of a payload replacement.

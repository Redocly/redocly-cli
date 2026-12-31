---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where a configurable rule with `filterInParentKeys`, `filterOutParentKeys`, `matchParentKeys`, or `where` did not check a component that an earlier `$ref` reached under a key that the rule skips.
The same applied to the `skip` function of a custom plugin visitor and to the `operation-4xx-problem-details-rfc7807` rule.

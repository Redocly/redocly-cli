---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where the rules that check examples ignored the keywords next to a `$ref` in a schema that another `$ref` pointed to.

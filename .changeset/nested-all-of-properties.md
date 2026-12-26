---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where the rules that check examples reported a property of a nested object when only one of the `allOf` branches declared it.

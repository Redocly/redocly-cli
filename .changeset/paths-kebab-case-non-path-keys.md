---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where the `paths-kebab-case` rule reported webhook names and callback expressions, which are not paths.

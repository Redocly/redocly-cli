---
'@redocly/cli': patch
'@redocly/openapi-core': patch
---

Fixed an issue where the `security-defined` rule reported a security scheme that is a `$ref` to another security scheme as undefined.

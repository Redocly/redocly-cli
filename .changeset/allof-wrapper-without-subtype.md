---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where the `no-illogical-composition-keywords` rule did not report a single-schema `allOf` that referenced a schema with a `discriminator` without declaring a subtype of it.

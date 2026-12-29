---
'@redocly/respect-core': patch
'@redocly/openapi-core': patch
---

Fixed an issue where the TypeScript types of `@redocly/respect-core` relied on the `json-schema-to-ts` package without listing it as a dependency.
The Arazzo types of `@redocly/respect-core` and `@redocly/openapi-core` follow the Arazzo Specification more closely, for example a `Replacement` requires its `target` and `value`.

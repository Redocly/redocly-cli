---
'@redocly/respect-core': patch
'@redocly/openapi-core': patch
---

Fixed an issue where the TypeScript types of `@redocly/respect-core` relied on the `json-schema-to-ts` package without listing it as a dependency.
The Arazzo types follow the specification more closely: a `Replacement` requires its `target` and `value`, the `failureActions` of a `Workflow` accept reusable objects, and a `RequestBody` payload in `@redocly/openapi-core` can be a number or a boolean.

---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where the rules that check examples, such as `no-invalid-media-type-examples`, and the `schema` assertion of configurable rules failed with the `compare is not a function` error when the schema used `formatMinimum` or another format comparison keyword.
These keywords are ignored because they are not part of JSON Schema.

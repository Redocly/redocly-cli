---
'@redocly/respect-core': patch
'@redocly/cli': patch
---

Fixed an issue where the response schema check in Respect failed with the `compare is not a function` error when the schema used `formatMinimum` or another format comparison keyword.
Respect ignores these keywords because they are not part of JSON Schema.

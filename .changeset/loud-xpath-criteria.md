---
'@redocly/respect-core': patch
'@redocly/cli': patch
---

Fixed an issue where Respect treated a criterion of a type that it doesn't support, such as `jsonpointer`, as passed.
The same applies to the criteria of success and failure actions.

**Warning:** A step with such a criterion fails. Use the `simple`, `regex`, or `jsonpath` type instead.

---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where the rules that check examples and the `schema` assertion failed with `compare is not a function` on keywords such as `formatMinimum`.
The rules and the assertion ignore these keywords, as Respect does.

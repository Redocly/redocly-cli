---
'@redocly/respect-core': patch
'@redocly/cli': patch
---

Fixed an issue where the output of a failed schema check in Respect left out a part of the errors.
The output had only one of the missing required properties of an object and no errors of its nested values, no `enum` error next to another failing property, and no error for a property whose name starts with a character such as `@`.
A value that did not match an `enum` with `null` produced the `Cannot read properties of null` error instead of the list of the allowed values.

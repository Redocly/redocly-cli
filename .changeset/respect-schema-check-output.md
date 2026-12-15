---
'@redocly/respect-core': patch
'@redocly/cli': patch
---

Changed the output of a failed schema check and a failed response header check in Respect.
The output marks the failing value on one line instead of every line of an object or an array, and marks the name of a property that the schema does not describe.
Each message is printed once, above the code frame, and the messages for one value share one frame.
The `enum` and `const` messages list the allowed values, and the code frame is aligned in the output of the `respect` command.
Removed the `better-ajv-errors` and `ajv` dependencies of `@redocly/respect-core`.

---
'@redocly/client-generator': minor
---

Changed `generateClient` to return the warnings of the run in `findings` instead of printing them.

**Note:** Read `findings` instead of passing the `onFinding` option, which is removed.
To get the warnings of a `collectGeneratedFiles` call, run the call inside `collectFindings`.

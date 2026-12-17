---
'@redocly/client-generator': minor
---

Changed `generateClient` to return the errors of an API description in `problems` instead of throwing an error.

**Note:** Check `problems` after the call.
`files` is empty when `problems` has an error.

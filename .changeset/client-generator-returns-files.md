---
'@redocly/client-generator': minor
---

Changed `generateClient` to take the API description in memory and return the generated files instead of reading or writing files.

**Warning:** If you call `generateClient` or `collectGeneratedFiles`, update your code to the options and results in the [package README](https://github.com/Redocly/redocly-cli/blob/main/packages/client-generator/README.md#api).

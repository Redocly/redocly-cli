---
'@redocly/client-generator': patch
'@redocly/cli': patch
---

Fixed an issue where the `generate-client` command failed when a `const` or an `enum` held an object or an array.

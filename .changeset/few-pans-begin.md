---
'@redocly/client-generator': patch
'@redocly/cli': patch
---

Fixed an issue where the `generate-client` command did not follow a `$ref` to a response, a parameter, or a request body in `components` that itself was a `$ref` to another one.

---
'@redocly/client-generator': patch
'@redocly/cli': patch
---

Fixed an issue where the `python` code samples and docs of the `generate-client` command passed a parameter by its original name after the generated method had renamed the argument, for example `body=` instead of `body_2=` for a path parameter named `body`.

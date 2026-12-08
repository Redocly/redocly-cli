---
'@redocly/client-generator': patch
'@redocly/cli': patch
---

Fixed an issue where the `python` client of the `generate-client` command sent the wrong value for a path or query parameter that shared its name with a variable in the generated method, such as `op`, `params`, or `url`.

---
'@redocly/client-generator': patch
'@redocly/cli': patch
---

Fixed an issue where a method of the `python` client of the `generate-client` command failed when a path or query parameter shared its name with a function or a builtin type the method uses, such as `send`, `encode`, or `str`.
A parameter with one of these names takes a `_2` suffix in every method, for example `send_2`.

---
'@redocly/client-generator': patch
'@redocly/cli': patch
---

Fixed an issue where the `python` client of the `generate-client` command repeated the key of an array query parameter with `explode: false`.
The client sends the items as one value, joined by the delimiter of the parameter's `style`, for example `state=running,paused`.

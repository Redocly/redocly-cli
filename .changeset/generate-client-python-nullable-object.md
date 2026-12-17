---
'@redocly/client-generator': patch
'@redocly/cli': patch
---

Fixed an issue where the `python` client of the `generate-client` command typed a nullable object schema as `Optional[Any]` instead of generating its class.

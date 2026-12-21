---
'@redocly/openapi-core': patch
'@redocly/cli': patch
---

Fixed an issue where an API description loaded from a URL could reference a local file by a Windows path, such as `C:\api\schemas.yaml`.

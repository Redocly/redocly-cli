---
'@redocly/cli': patch
---

Fixed an issue where Respect sent every `$file()` upload in a `multipart/form-data` request body as `application/octet-stream`, so APIs that check the part's content type rejected the file. The file's content type is now taken from its extension.

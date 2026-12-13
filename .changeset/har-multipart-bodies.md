---
'@redocly/cli': patch
---

Fixed an issue where Respect left `multipart/form-data` request bodies out of its HAR output, so `drift` reported "Missing required request body" for multipart uploads.
The HAR records the form fields as `postData.params`, a file by its name and type, and `drift` reads them as the request body.

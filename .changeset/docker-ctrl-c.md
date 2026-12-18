---
'@redocly/cli': patch
---

Fixed an issue where commands in the official Docker image, such as `preview`, did not stop on `Ctrl+C` or `docker stop`.

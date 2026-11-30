---
'@redocly/client-generator': patch
'@redocly/cli': patch
---

Fixed an issue where the `php` client of the `generate-client` command failed with the `could not be converted to string` error when a path parameter was an enum.

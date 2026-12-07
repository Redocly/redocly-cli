---
'@redocly/client-generator': patch
'@redocly/cli': patch
---

Fixed an issue where the `php` client of the `generate-client` command failed to load when a parameter or a schema property was named `this`.

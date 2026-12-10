---
'@redocly/cli': patch
---

Fixed an issue where the `recheck` command did not lint a `description` next to a `$ref`, for example in a parameter, a response, or a schema property.

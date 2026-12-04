---
'@redocly/cli': patch
---

Fixed an issue where the experimental `score` command ignored a `description` next to a parameter `$ref`, and the keywords next to a schema property `$ref`, in OpenAPI 3.1 and 3.2 descriptions.

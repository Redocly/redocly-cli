---
'@redocly/cli': patch
---

Fixed an issue where the experimental `score` command scored an API description that doesn't follow the OpenAPI structure, such as `paths: hello`.
The command now fails that API with the problems that the `struct` rule reports.

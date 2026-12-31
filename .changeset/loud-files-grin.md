---
'@redocly/cli': minor
---

Added the experimental `merge` command to combine two OpenAPI descriptions of the same API.
It matches operations by path and HTTP method so you can add descriptions, examples, and responses from tests while keeping the schemas and operation IDs from your application.

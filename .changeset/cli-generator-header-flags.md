---
'@redocly/client-generator': minor
'@redocly/cli': minor
---

Added flags for header and cookie parameters, and the response body of a failed request, to the CLI that the experimental `cli` generator creates.

**Note:** A command with a required header or cookie parameter now fails with a usage error when its flag is missing.

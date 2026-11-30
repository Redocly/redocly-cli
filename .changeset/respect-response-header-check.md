---
'@redocly/respect-core': minor
'@redocly/cli': minor
---

Added the `RESPONSE_HEADER_CHECK` check to Respect to verify that responses include the required headers and that header values match the API description.
To relax the check, use `--severity RESPONSE_HEADER_CHECK=warn` or `--severity RESPONSE_HEADER_CHECK=off`.

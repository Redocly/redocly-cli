---
'@redocly/respect-core': minor
'@redocly/cli': minor
---

Added `format` validation to the workflow inputs check in Respect.
An input that does not match its `format`, such as `format: date`, produces a warning, and the workflow still runs.

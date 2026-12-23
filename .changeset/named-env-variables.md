---
'@redocly/respect-core': patch
'@redocly/cli': patch
---

Fixed an issue where Respect passed every environment variable to a workflow with an `env` input that names no variables, such as `env: { type: string }`, and ignored the `env` value from `--input`.

**Warning:** An `env` input with only `type: object` gets no environment variables. List the variables that the workflow reads in its `properties`.

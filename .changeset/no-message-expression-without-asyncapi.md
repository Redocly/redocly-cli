---
'@redocly/openapi-core': minor
'@redocly/cli': minor
---

Added the `no-message-expression-without-asyncapi` rule for Arazzo 1.1 descriptions.
The rule reports a `$message` runtime expression in a step that calls an OpenAPI operation or a workflow, because only a step that calls an AsyncAPI operation receives a message.
The `recommended` ruleset reports it as an error.

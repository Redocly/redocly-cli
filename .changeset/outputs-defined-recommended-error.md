---
'@redocly/openapi-core': minor
'@redocly/cli': minor
---

Changed the severity of the `outputs-defined` rule for Arazzo in the `recommended` ruleset from `warn` to `error`.
The `lint` command fails on a runtime expression that references a step, a workflow, or an output that is not defined, such as `$steps.missing.outputs.id`.
To keep the warning, set `outputs-defined: warn` in the `rules` of your `redocly.yaml`.

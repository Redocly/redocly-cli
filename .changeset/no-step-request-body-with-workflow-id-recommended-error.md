---
'@redocly/openapi-core': minor
'@redocly/cli': minor
---

Changed the severity of the `no-step-requestBody-with-workflowId` rule for Arazzo in the `recommended` ruleset from `warn` to `error`.
The `lint` command fails on a step that uses `workflowId` together with `requestBody`, because the request body is not passed to the workflow.
To keep the warning, set `no-step-requestBody-with-workflowId: warn` in the `rules` of your `redocly.yaml`.

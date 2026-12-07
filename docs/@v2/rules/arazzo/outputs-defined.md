---
seo:
  description: Require Arazzo step outputs to be defined before reference with the outputs-defined rule, and configure severity in redocly.yaml.
---

# outputs-defined

The output value should be defined before usage.

| Arazzo | Compatibility |
| ------ | ------------- |
| 1.x    | ✅            |

## Design principles

In Arazzo, every `outputs` mapping—linking a friendly name to a dynamic output value—must be explicitly defined before it is referenced or used elsewhere in the description.

A `$steps.<stepId>.outputs.<name>` expression must name a step that exists and an output that the step defines.
A `$workflows.<workflowId>.outputs.<name>` expression must name a workflow that exists and an output that the workflow defines.
An expression that names a missing step, workflow, or output has no value when the workflow runs.
The rule checks the expressions in parameters, action parameters, request bodies, outputs, the `context` and `condition` of criteria, and the `x-operation` and `x-security` extensions.

A `stepId` is unique only within its workflow.
The rule looks up a `$steps.<stepId>.outputs.<name>` expression in the workflow that contains it.
Two workflows can use the same `stepId`, and the rule reports a reference to a step of another workflow.
A reusable success or failure action in `components` is not limited to a specific workflow.
For a `$steps.<stepId>.outputs.<name>` expression in a reusable action, the rule searches every workflow for a step with that `stepId`.
The rule accepts the expression if one of these steps defines the output.

## Configuration

| Option   | Type   | Description                                                                                |
| -------- | ------ | ------------------------------------------------------------------------------------------ |
| Option   | Type   | Description                                                                                 |
| -------- | ------ | ------------------------------------------------------------------------------------------- |
| severity | string | Possible values: `off`, `warn`, `error`. Default: `error` (in `recommended` configuration). |

An example configuration:

```yaml
rules:
  outputs-defined: error
```

## Examples

Given the following configuration:

```yaml
rules:
  outputs-defined: error
```

Example of a **correct** `outputs` description:

```yaml Correct example
workflows:
  - workflowId: events-crud
    steps:
      - stepId: create-event
        operationPath: $sourceDescriptions.museum-api#/paths/~1special-events/post
        requestBody:
          payload:
            name: 'Mermaid Treasure Identification and Analysis'
            description: 'Identify and analyze mermaid treasures'
        outputs:
          specialEventId: $response.body#/id
    outputs:
      createdEventId: $steps.create-event.outputs.specialEventId
```

Example of an **incorrect** `outputs` description:

```yaml Incorrect example
workflows:
  - workflowId: events-crud
    steps:
      - stepId: create-event
        operationPath: $sourceDescriptions.museum-api#/paths/~1special-events/post
        outputs:
          specialEventId: $response.body#/id
    outputs:
      createdEventId: $steps.get-event.outputs.specialEventId # the workflow has no get-event step
      eventName: $steps.create-event.outputs.name # the create-event step defines no name output
```

## Resources

- [Rule source](https://github.com/Redocly/redocly-cli/blob/main/packages/core/src/rules/arazzo/outputs-defined.ts)

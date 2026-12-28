---
seo:
  description: Find Arazzo workflows and steps that depend on each other in a cycle with the no-dependsOn-cycles rule.
---

# no-dependsOn-cycles

Reports workflows and steps that depend on each other in a cycle, so that none of them can ever run.

| Arazzo | Compatibility |
| ------ | ------------- |
| 1.x    | ✅            |

## Design principles

The `dependsOn` field of a workflow lists the workflows that must complete before the workflow runs.
Arazzo 1.1.0 adds the same field to a step: it lists the steps that must complete before the step runs.
When workflows or steps depend on each other in a cycle, each of them waits for another one, so none of them can ever run.
The same applies to a workflow or a step that depends on itself.

The rule reports a cycle with the chain of its workflows or steps.
It also finds a cycle between steps of different workflows of the same document.
When cycles share workflows or steps, the rule reports only enough chains to include each of them.

The rule does not open other Arazzo documents, so it does not report a cycle that goes through a `$sourceDescriptions.<name>` reference.

The [workflow-dependsOn](./workflow-dependsOn.md) and [spec-step-dependsOn-defined](./spec-step-dependsOn-defined.md) rules check that the workflows and the steps in the `dependsOn` lists exist.

## Configuration

| Option   | Type   | Description                                                                                 |
| -------- | ------ | ------------------------------------------------------------------------------------------- |
| severity | string | Possible values: `off`, `warn`, `error`. Default: `error` (in `recommended` configuration). |

An example configuration:

```yaml
rules:
  no-dependsOn-cycles: error
```

## Examples

Given the following configuration:

```yaml
rules:
  no-dependsOn-cycles: error
```

Example of **incorrect** workflows that depend on each other:

```yaml Incorrect example
workflows:
  - workflowId: place-order
    dependsOn:
      - pay-order
    steps:
      - stepId: create-order
        operationId: cafe-api.createOrder
  - workflowId: pay-order
    dependsOn:
      - place-order
    steps:
      - stepId: update-order
        operationId: cafe-api.updateOrder
```

Example of **incorrect** steps that depend on each other:

```yaml Incorrect example
workflows:
  - workflowId: place-order
    steps:
      - stepId: create-order
        operationId: cafe-api.createOrder
        dependsOn:
          - get-order
      - stepId: get-order
        operationId: cafe-api.getOrderById
        dependsOn:
          - create-order
```

Example of **correct** workflows and steps:

```yaml Correct example
workflows:
  - workflowId: place-order
    steps:
      - stepId: create-order
        operationId: cafe-api.createOrder
      - stepId: get-order
        operationId: cafe-api.getOrderById
        dependsOn:
          - create-order
  - workflowId: pay-order
    dependsOn:
      - place-order
    steps:
      - stepId: update-order
        operationId: cafe-api.updateOrder
```

## Related rules

- [no-endless-workflow-calls](./no-endless-workflow-calls.md)
- [spec-step-dependsOn-defined](./spec-step-dependsOn-defined.md)
- [step-dependsOn-unique](./step-dependsOn-unique.md)
- [workflow-dependsOn](./workflow-dependsOn.md)

## Resources

- [Rule source](https://github.com/Redocly/redocly-cli/blob/main/packages/core/src/rules/arazzo/no-dependsOn-cycles.ts)
- [Workflow Object](https://spec.openapis.org/arazzo/latest.html#workflow-object) in the Arazzo specification
- [Step Object](https://spec.openapis.org/arazzo/latest.html#step-object) in the Arazzo specification

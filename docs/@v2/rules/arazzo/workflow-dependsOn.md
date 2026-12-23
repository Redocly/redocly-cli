# workflow-dependsOn

Requires the items in the `workflow` `dependsOn` property to exist, to be unique, and not to form a cycle.

| Arazzo | Compatibility |
| ------ | ------------- |
| 1.x    | ✅            |

## Design principles

To avoid ambiguity or potential clashes, the `dependsOn` list values should be unique.

The Arazzo specification requires the workflows in the `dependsOn` list to complete before the workflow runs.
When workflows depend on each other in a cycle, each of them waits for another one, so none of them can ever run.
The same applies to a workflow that depends on itself.
The rule reports a cycle with the chain of its workflows.
When cycles share workflows, the rule reports only enough chains to include each of the workflows.

The rule does not open other Arazzo documents, so it does not report a cycle that goes through a `$sourceDescriptions.<name>.<workflowId>` reference.

## Configuration

| Option   | Type   | Description                                             |
| -------- | ------ | ------------------------------------------------------- |
| severity | string | Possible values: `off`, `warn`, `error`. Default `off`. |

An example configuration:

```yaml
rules:
  workflow-dependsOn: error
```

## Examples

Given the following configuration:

```yaml
rules:
  workflow-dependsOn: error
```

Example of a **correct** `dependsOn` list:

```yaml Correct example
workflows:
  - workflowId: get-museum-hours
    description: This workflow demonstrates how to get the museum opening hours and buy tickets.
    dependsOn:
      - get-museum-hours-2
      - get-museum-hours-3
```

Example of **incorrect** `dependsOn` lists that form a cycle:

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

## Related rules

- [no-endless-workflow-calls](./no-endless-workflow-calls.md)
- [spec-step-dependsOn-defined](./spec-step-dependsOn-defined.md)
- [workflowId-unique](./workflowId-unique.md)

## Resources

- [Rule source](https://github.com/Redocly/redocly-cli/blob/main/packages/core/src/rules/arazzo/workflow-dependsOn.ts)

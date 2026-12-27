---
seo:
  description: Find Arazzo workflows that call each other without end with the no-endless-workflow-calls rule.
---

# no-endless-workflow-calls

Reports workflows whose first steps call each other, so that no step can ever complete.

| Arazzo | Compatibility |
| ------ | ------------- |
| 1.x    | ✅            |

## Design principles

A step that uses `workflowId` completes when the workflow that it calls ends.
When the first step of a workflow calls another workflow, and the first step of that workflow calls the first workflow again, no step completes.
The success criteria and the actions of a step apply only after the step completes, so nothing can end these calls.
The same applies to a workflow whose first step calls the workflow itself.

The Arazzo specification does not forbid workflows that call each other.
Some descriptions need such calls, for example to load the next page or to wait for a status.
For this reason, the `spec` ruleset does not include the `no-endless-workflow-calls` rule, and the rule follows only the first step of each workflow.
The rule does not report the following calls, because something can end them:

- A call from a later step, because a step before it can end the workflow.
- A `goto` action, because it runs only after a step completes.
- A first step with the `timeout` field of Arazzo 1.1.0, because the step fails when the timeout expires.
- A first step with the `dependsOn` field of Arazzo 1.1.0, because another step can run before it.

Respect does not support the `timeout` and `dependsOn` fields of a step, so they do not end the calls when Respect runs the workflows.
Such a run ends when it reaches the maximum number of steps, which the `--max-steps` option of the [`respect` command](../../commands/respect.md#options) sets.

The `no-endless-workflow-calls` rule does not open other Arazzo documents, so it does not follow a `$sourceDescriptions.<name>.<workflowId>` reference.

## Configuration

| Option   | Type   | Description                                                                                |
| -------- | ------ | ------------------------------------------------------------------------------------------ |
| severity | string | Possible values: `off`, `warn`, `error`. Default: `warn` (in `recommended` configuration). |

An example configuration:

```yaml
rules:
  no-endless-workflow-calls: warn
```

## Examples

Given the following configuration:

```yaml
rules:
  no-endless-workflow-calls: warn
```

Example of **incorrect** workflows:

```yaml Incorrect example
workflows:
  - workflowId: list-menu
    steps:
      - stepId: list-orders
        workflowId: list-orders
      - stepId: list-menu-items
        operationId: cafe-api.listMenuItems
  - workflowId: list-orders
    steps:
      - stepId: list-menu
        workflowId: list-menu
```

Example of a **correct** workflow that calls itself to load the next page and ends on the last page:

```yaml Correct example
workflows:
  - workflowId: list-all-pages
    inputs:
      type: object
      properties:
        after:
          type: string
    steps:
      - stepId: list-page
        operationId: cafe-api.listMenuItems
        parameters:
          - name: after
            in: query
            value: $inputs.after
        outputs:
          endCursor: $response.body#/page/endCursor
        onSuccess:
          - name: last-page
            type: end
            criteria:
              - condition: $response.body#/page/hasNextPage == false
      - stepId: list-next-pages
        workflowId: list-all-pages
        parameters:
          - name: after
            value: $steps.list-page.outputs.endCursor
```

## Related rules

- [no-dependsOn-cycles](./no-dependsOn-cycles.md)
- [spec-action-workflowId-defined](./spec-action-workflowId-defined.md)
- [spec-step-workflowId-defined](./spec-step-workflowId-defined.md)

## Resources

- [Rule source](https://github.com/Redocly/redocly-cli/blob/main/packages/core/src/rules/arazzo/no-endless-workflow-calls.ts)
- [Step Object](https://spec.openapis.org/arazzo/latest.html#step-object) in the Arazzo specification

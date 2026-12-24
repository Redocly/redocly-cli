---
seo:
  description: Require unique step references in the dependsOn list of an Arazzo 1.1 step with the step-dependsOn-unique rule.
---

# step-dependsOn-unique

A step must not be listed more than once in the `dependsOn` list of a step.

| Arazzo | Compatibility |
| ------ | ------------- |
| 1.0.x  | ❌            |
| 1.1.x  | ✅            |

## Design principles

Arazzo 1.1.0 adds the `dependsOn` field to a step.
The field lists the steps that must complete before the step runs.
The JSON Schema of the Arazzo specification requires the values in the list to be unique.
A repeated value adds nothing: the step waits for the same step once.
It usually means that another step was meant, so the rule reports each repeated value.

The `step-dependsOn-unique` rule compares the values as they are written.
It does not report a step that is listed once by its `stepId` and once as `$workflows.<workflowId>.steps.<stepId>`.

## Configuration

| Option   | Type   | Description                                                                                 |
| -------- | ------ | ------------------------------------------------------------------------------------------- |
| severity | string | Possible values: `off`, `warn`, `error`. Default: `error` (in `recommended` configuration). |

An example configuration:

```yaml
rules:
  step-dependsOn-unique: error
```

## Examples

Given the following configuration:

```yaml
rules:
  step-dependsOn-unique: error
```

Example of an **incorrect** step that lists the same step twice:

```yaml Incorrect example
workflows:
  - workflowId: place-order
    steps:
      - stepId: list-menu-items
        operationId: cafe-api.listMenuItems
      - stepId: create-order
        operationId: cafe-api.createOrder
      - stepId: get-order
        operationId: cafe-api.getOrderById
        dependsOn:
          - create-order
          - create-order
```

Example of a **correct** step that lists each step once:

```yaml Correct example
workflows:
  - workflowId: place-order
    steps:
      - stepId: list-menu-items
        operationId: cafe-api.listMenuItems
      - stepId: create-order
        operationId: cafe-api.createOrder
      - stepId: get-order
        operationId: cafe-api.getOrderById
        dependsOn:
          - list-menu-items
          - create-order
```

## Related rules

- [no-dependsOn-cycles](./no-dependsOn-cycles.md)
- [spec-step-dependsOn-defined](./spec-step-dependsOn-defined.md)
- [stepId-unique](./stepId-unique.md)
- [workflow-dependsOn](./workflow-dependsOn.md)

## Resources

- [Rule source](https://github.com/Redocly/redocly-cli/blob/main/packages/core/src/rules/arazzo/step-dependsOn-unique.ts)
- [Step Object](https://spec.openapis.org/arazzo/latest.html#step-object) in the Arazzo specification
- [JSON Schema](https://spec.openapis.org/arazzo/1.1/schema/2026-04-15) of the Arazzo 1.1 specification

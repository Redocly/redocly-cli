# spec-step-action-asyncapi

A step that uses `workflowId` must not have the `action` field.

| Arazzo | Compatibility |
| ------ | ------------- |
| 1.0.x  | ❌            |
| 1.1.x  | ✅            |

## Design principles

Arazzo 1.1.0 adds the `action` field to a step.
The field says whether the step sends a message to a channel of an AsyncAPI description or receives a message from it.
The Arazzo specification states that the field is only applicable for `asyncapi` steps.

A step that uses `workflowId` runs another workflow.
It does not send or receive a message, so the `action` field has no meaning there.
The `spec-step-action-asyncapi` rule reports the `action` field of such a step.

The rule does not check the `type` of the source description behind an `operationId` or an `operationPath`.

## Configuration

| Option   | Type   | Description                                                                                 |
| -------- | ------ | ------------------------------------------------------------------------------------------- |
| severity | string | Possible values: `off`, `warn`, `error`. Default: `error` (in `recommended` configuration). |

An example configuration:

```yaml
rules:
  spec-step-action-asyncapi: error
```

## Examples

Given the following configuration:

```yaml
rules:
  spec-step-action-asyncapi: error
```

Example of an **incorrect** step that runs a workflow and has the `action` field:

```yaml Incorrect example
workflows:
  - workflowId: create-order
    steps:
      - stepId: send-order
        operationId: cafe-events.sendOrder
        action: send
  - workflowId: order-for-ada
    steps:
      - stepId: create-order
        workflowId: create-order
        action: send
```

Example of a **correct** step that runs a workflow, next to an AsyncAPI step that has the `action` field:

```yaml Correct example
workflows:
  - workflowId: create-order
    steps:
      - stepId: send-order
        operationId: cafe-events.sendOrder
        action: send
  - workflowId: order-for-ada
    steps:
      - stepId: create-order
        workflowId: create-order
```

## Related rules

- [no-step-requestBody-with-workflowId](./no-step-requestBody-with-workflowId.md)
- [spec-step-mutually-exclusive-fields](./spec-step-mutually-exclusive-fields.md)
- [spec-step-workflowId-defined](./spec-step-workflowId-defined.md)

## Resources

- [Rule source](https://github.com/Redocly/redocly-cli/blob/main/packages/core/src/rules/arazzo/spec-step-action-asyncapi.ts)
- [Step Object](https://spec.openapis.org/arazzo/latest.html#step-object) in the Arazzo specification

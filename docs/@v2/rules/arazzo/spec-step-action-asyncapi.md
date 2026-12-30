---
seo:
  description: Require the action field on Arazzo steps calling AsyncAPI operations and disallow it on OpenAPI or workflow steps with spec-step-action-asyncapi.
---

# spec-step-action-asyncapi

A step that calls an AsyncAPI operation must have the `action` field.
A step that calls an OpenAPI operation or runs a workflow **must not** have it.

| Arazzo | Compatibility |
| ------ | ------------- |
| 1.0.x  | ❌            |
| 1.1.x  | ✅            |

## Design principles

Arazzo 1.1.0 adds the `action` field to a step.
The field says whether the step sends a message to a channel of an AsyncAPI description or receives a message from it.
The Arazzo specification states that the field is only applicable for `asyncapi` steps.

A step that calls an OpenAPI operation sends an HTTP request.
A step that uses `workflowId` runs another workflow.
Neither sends or receives a message, so the `action` field has no meaning there.
The `spec-step-action-asyncapi` rule reports the `action` field of such a step.

A step that calls an AsyncAPI operation needs the `action` field.
Without it, a tool cannot tell whether to send a message or to wait for one.
The JSON Schema of the Arazzo specification requires the field in an AsyncAPI step, but it cannot read the `type` of a source description.
The schema accepts a step with an `operationId` and no `action`.
The rule reports such a step when its `operationId` belongs to a source description with the `asyncapi` type.
The `struct` rule reports a step with a `channelPath` and no `action`.

The rule reads the kind of the step from the `type` of the source description that the step names.
A step names it with `$sourceDescriptions.<name>`, or with the short form `<name>.<operationId>` that Respect accepts.
For a source description without a `type`, the rule reads the type from the file of the source description.
The rule skips a step whose source description is not defined or has an unknown type, and a step that uses `channelPath`.

A step with a plain `operationId` names no source description.
The rule checks it when all source descriptions with operations have the same `type`.
A step that uses the `x-operation` extension of Respect sends an HTTP request, so the rule checks it too.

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

Example of two **incorrect** steps: one calls an OpenAPI operation, and one runs a workflow:

```yaml Incorrect example
sourceDescriptions:
  - name: cafe-api
    type: openapi
    url: openapi.yaml
workflows:
  - workflowId: create-order
    steps:
      - stepId: create-order
        operationId: $sourceDescriptions.cafe-api.createOrder
        action: send
  - workflowId: order-for-ada
    steps:
      - stepId: create-order
        workflowId: create-order
        action: send
```

Example of an **incorrect** step that calls an AsyncAPI operation and has no `action` field:

```yaml Incorrect example
sourceDescriptions:
  - name: cafe-events
    type: asyncapi
    url: cafe-events.yaml
workflows:
  - workflowId: create-order
    steps:
      - stepId: send-order
        operationId: $sourceDescriptions.cafe-events.sendOrder
```

Example of a **correct** description, where only the step that calls an AsyncAPI operation has the `action` field:

```yaml Correct example
sourceDescriptions:
  - name: cafe-api
    type: openapi
    url: openapi.yaml
  - name: cafe-events
    type: asyncapi
    url: asyncapi.yaml
workflows:
  - workflowId: create-order
    steps:
      - stepId: create-order
        operationId: $sourceDescriptions.cafe-api.createOrder
      - stepId: receive-order-status
        operationId: $sourceDescriptions.cafe-events.receiveOrderStatus
        action: receive
  - workflowId: order-for-ada
    steps:
      - stepId: create-order
        workflowId: create-order
```

## Related rules

- [no-message-expression-without-asyncapi](./no-message-expression-without-asyncapi.md)
- [no-step-requestBody-with-workflowId](./no-step-requestBody-with-workflowId.md)
- [spec-step-correlationId-receive](./spec-step-correlationId-receive.md)
- [spec-step-mutually-exclusive-fields](./spec-step-mutually-exclusive-fields.md)
- [spec-step-operationId-resolved](./spec-step-operationId-resolved.md)
- [spec-step-workflowId-defined](./spec-step-workflowId-defined.md)
- [struct](../common/struct.md)

## Resources

- [Rule source](https://github.com/Redocly/redocly-cli/blob/main/packages/core/src/rules/arazzo/spec-step-action-asyncapi.ts)
- [Step Object](https://spec.openapis.org/arazzo/latest.html#step-object) in the Arazzo specification

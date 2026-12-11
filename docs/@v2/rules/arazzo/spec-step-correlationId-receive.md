---
seo:
  description: 'Allow correlationId only in AsyncAPI steps with action: receive in Arazzo 1.1 descriptions with the spec-step-correlationId-receive rule.'
---

# spec-step-correlationId-receive

A step with a `correlationId` must be an AsyncAPI step with `action: receive`.

| Arazzo | Compatibility |
| ------ | ------------- |
| 1.0.x  | ❌            |
| 1.1.x  | ✅            |

## Design principles

Arazzo 1.1.0 adds the `correlationId` field to a step.
A step that receives a message uses the field to pick the message that belongs to an earlier request.
The Arazzo specification applies the field only to `asyncapi` steps with `action: receive`.
A step that sends a message does not wait for one, so it has nothing to match.
A step that calls an OpenAPI operation or runs a workflow does not receive a message at all.

The `spec-step-correlationId-receive` rule reports a `correlationId` in:

- a step that has `action: send` or no `action`
- a step that calls an OpenAPI operation or runs a workflow, also when the step has `action: receive`

To send a correlation identifier with a message, pass it as a parameter of the step.

The rule reads the kind of the step from the `type` of the source description that the step names, in the same way as the [spec-step-action-asyncapi](./spec-step-action-asyncapi.md) rule.
When the source description is not defined or has no `type`, the rule checks only the `action` of the step.
The rule does not open the source description, so it does not check that the value matches the correlation ID defined there.

## Configuration

| Option   | Type   | Description                                                                                 |
| -------- | ------ | ------------------------------------------------------------------------------------------- |
| severity | string | Possible values: `off`, `warn`, `error`. Default: `error` (in `recommended` configuration). |

An example configuration:

```yaml
rules:
  spec-step-correlationId-receive: error
```

## Examples

Given the following configuration:

```yaml
rules:
  spec-step-correlationId-receive: error
```

Example of an **incorrect** step with a `correlationId` and `action: send`:

```yaml Incorrect example
workflows:
  - workflowId: place-order
    steps:
      - stepId: send-order
        operationId: $sourceDescriptions.order-events.placeOrder
        action: send
        correlationId: $inputs.requestId
```

Example of an **incorrect** step that has a `correlationId` and calls an OpenAPI operation:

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
        action: receive
        correlationId: $inputs.requestId
```

Example of **correct** steps, where the sending step passes the identifier as a parameter and the receiving step has the `correlationId`:

```yaml Correct example
workflows:
  - workflowId: place-order
    steps:
      - stepId: send-order
        operationId: $sourceDescriptions.order-events.placeOrder
        action: send
        parameters:
          - name: requestId
            in: header
            value: $inputs.requestId
      - stepId: await-confirmation
        operationId: $sourceDescriptions.order-events.confirmOrder
        action: receive
        correlationId: $inputs.requestId
```

## Related rules

- [spec-step-action-asyncapi](./spec-step-action-asyncapi.md)
- [spec-step-mutually-exclusive-fields](./spec-step-mutually-exclusive-fields.md)
- [struct](../common/struct.md)

## Resources

- [Rule source](https://github.com/Redocly/redocly-cli/blob/main/packages/core/src/rules/arazzo/spec-step-correlationId-receive.ts)
- [Step Object](https://spec.openapis.org/arazzo/latest.html#step-object) in the Arazzo specification

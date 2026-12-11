---
seo:
  description: 'Require action: receive on Arazzo 1.1 steps that define correlationId with the spec-step-correlationId-receive rule.'
---

# spec-step-correlationId-receive

A step with a `correlationId` must have `action: receive`.

| Arazzo | Compatibility |
| ------ | ------------- |
| 1.0.x  | ❌            |
| 1.1.x  | ✅            |

## Design principles

Arazzo 1.1.0 adds the `correlationId` field to a step.
A step that receives a message uses the field to pick the message that belongs to an earlier request.
The Arazzo specification applies the field only to a step with `action: receive`.
A step that sends a message does not wait for one, so it has nothing to match.

The `spec-step-correlationId-receive` rule reports a `correlationId` in a step that has `action: send` or no `action`.

To send a correlation identifier with a message, pass it as a parameter of the step.

The rule does not open the source description.
It does not check that the step calls an AsyncAPI operation, or that the value matches the correlation ID defined there.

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

- [spec-step-mutually-exclusive-fields](./spec-step-mutually-exclusive-fields.md)
- [struct](../common/struct.md)

## Resources

- [Rule source](https://github.com/Redocly/redocly-cli/blob/main/packages/core/src/rules/arazzo/spec-step-correlationId-receive.ts)
- [Step Object](https://spec.openapis.org/arazzo/latest.html#step-object) in the Arazzo specification

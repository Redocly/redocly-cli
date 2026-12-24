---
seo:
  description: Disallow the $message runtime expression in Arazzo steps that call OpenAPI operations or workflows with the no-message-expression-without-asyncapi rule.
---

# no-message-expression-without-asyncapi

Disallows the `$message` runtime expression in a step that calls an OpenAPI operation or a workflow.

| Arazzo | Compatibility |
| ------ | ------------- |
| 1.0.x  | ❌            |
| 1.1.x  | ✅            |

## Design principles

Arazzo 1.1.0 adds the `$message` runtime expression, which reads the header or the payload of a message.
Only a step that calls an AsyncAPI operation sends or receives a message.
A step that calls an OpenAPI operation gets an HTTP response.
A step that uses `workflowId` gets the outputs of a workflow.
In both, `$message` has no value.
An output or a criterion that reads it can never work, and a tool can leave the value empty without telling you.

To read the result of an OpenAPI operation, use `$response`, `$statusCode`, and the other HTTP expressions.
To read the result of a workflow, use `$outputs`.
To use a message that another step received, define an output in that step and reference it with `$steps.<stepId>.outputs.<name>`.

The `no-message-expression-without-asyncapi` rule checks the `parameters`, `requestBody`, `successCriteria`, `onSuccess`, `onFailure`, and `outputs` of a step.
It reports a value that starts with `$message.` or embeds it in `{}`, and a condition that uses it as an operand.
Other text that mentions `$message.` is not an expression.
The rule does not follow a Reusable Object into `components`.

It reads the kind of the step from the `type` of the source description that the step names.
A step names it with `$sourceDescriptions.<name>`, or with the short form `<name>.<operationId>` that Respect accepts.
For a source description without a `type`, the rule reads the type from the file of the source description.
It skips a step whose source description is not defined or has an unknown type, and a step that uses `channelPath`.

A step with a plain `operationId` names no source description.
The rule checks it when all source descriptions with operations have the same `type`.
A step that uses the `x-operation` extension of Respect sends an HTTP request, so the rule checks it too.

The specification does not forbid the expression with a `MUST NOT`, and the runtime expression grammar accepts `$message` everywhere.
That is why the [spec-no-invalid-runtime-expressions](./spec-no-invalid-runtime-expressions.md) rule does not report it, and why the `no-message-expression-without-asyncapi` rule is not part of the `spec` ruleset.
The `recommended` ruleset reports it as an error, because the expression never gets a value and the step does not do what it describes.

## Configuration

| Option   | Type   | Description                                                                                 |
| -------- | ------ | ------------------------------------------------------------------------------------------- |
| severity | string | Possible values: `off`, `warn`, `error`. Default: `error` (in `recommended` configuration). |

An example configuration:

```yaml
rules:
  no-message-expression-without-asyncapi: error
```

## Examples

Given the following configuration:

```yaml
rules:
  no-message-expression-without-asyncapi: error
```

Example of an **incorrect** step:

```yaml Incorrect example
sourceDescriptions:
  - name: cafe-api
    type: openapi
    url: openapi.yaml
workflows:
  - workflowId: place-order
    steps:
      - stepId: create-order
        operationId: createOrder
        outputs:
          orderId: $message.payload#/id
```

Example of **correct** steps:

```yaml Correct example
sourceDescriptions:
  - name: cafe-api
    type: openapi
    url: openapi.yaml
  - name: cafe-events
    type: asyncapi
    url: asyncapi.yaml
workflows:
  - workflowId: place-order
    steps:
      - stepId: create-order
        operationId: $sourceDescriptions.cafe-api.createOrder
        outputs:
          orderId: $response.body#/id
      - stepId: receive-order-update
        operationId: $sourceDescriptions.cafe-events.orderUpdated
        action: receive
        outputs:
          status: $message.payload#/status
```

## Related rules

- [outputs-defined](./outputs-defined.md)
- [sourceDescription-type](./sourceDescription-type.md)
- [spec-no-invalid-runtime-expressions](./spec-no-invalid-runtime-expressions.md)

## Resources

- [Rule source](https://github.com/Redocly/redocly-cli/blob/main/packages/core/src/rules/arazzo/no-message-expression-without-asyncapi.ts)
- [Runtime Expressions in the Arazzo specification](https://spec.openapis.org/arazzo/latest.html#runtime-expressions)

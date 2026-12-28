# spec-sourceDescriptions-defined

Requires a `$sourceDescriptions.<name>` reference to use the `name` of a source description defined in `sourceDescriptions`.
Requires the `operationPath` and the `channelPath` of a step to reference a source description.

| Arazzo | Compatibility |
| ------ | ------------- |
| 1.x    | ✅            |

## Design principles

A step points to an operation or a workflow of a source description with a runtime expression, such as `$sourceDescriptions.<name>.<workflowId>`.
The Arazzo specification requires the referenced operation or workflow to exist in one of the `sourceDescriptions`.
A reference with a name that is not in the `sourceDescriptions` list cannot be resolved, so the step cannot run.

The `spec-sourceDescriptions-defined` rule reports such a reference in the following fields:

- `operationPath` and `workflowId` of a step.
- `workflowId` of a success or a failure action.
- `channelPath` and `dependsOn` of a step (Arazzo 1.1).

The rule does not check the `workflowId` of an action with the `end` type, because the field is not relevant there.

The `operationPath` and the `channelPath` of a step combine a reference to a source description with a JSON Pointer.
The Arazzo specification requires a runtime expression to identify the source description, such as `{$sourceDescriptions.<name>.url}#/paths/~1orders/post`.
The rule reports an `operationPath` or a `channelPath` without a `$sourceDescriptions.<name>` reference, such as `#/paths/~1orders/post`.
The JSON Pointer alone does not tell which description it belongs to.

Respect also resolves an `operationPath` that starts with the `url` of a source description, such as `cafe.yaml#/paths/~1orders/post`.
The source description must have the `openapi` or the `arazzo` type.
For a source description without a `type`, the rule reads the type from its file, and accepts the form when it cannot read the type.
The specification does not define this form, but the rule accepts it.
The rule reports this form in a `channelPath`, and in an `operationPath` that starts with the `url` of a source description with another type.

The rule checks only the name of the source description.
It does not check that the operation or the workflow exists in that source description.
The `spec-step-operationId-resolved` rule checks the `operationId` of a step.
The [workflow-dependsOn](./workflow-dependsOn.md) rule checks the references in the `dependsOn` list of a workflow.
The [spec-step-dependsOn-defined](./spec-step-dependsOn-defined.md) rule checks the steps that the `dependsOn` list of a step references in the same document.
The [spec-step-channelPath-asyncapi](./spec-step-channelPath-asyncapi.md) rule checks the type of the source description that a `channelPath` references.

## Configuration

| Option   | Type   | Description                                                                                 |
| -------- | ------ | ------------------------------------------------------------------------------------------- |
| severity | string | Possible values: `off`, `warn`, `error`. Default: `error` (in `recommended` configuration). |

An example configuration:

```yaml
rules:
  spec-sourceDescriptions-defined: error
```

## Examples

Given the following configuration:

```yaml
rules:
  spec-sourceDescriptions-defined: error
```

Example of an **incorrect** reference to a source description that is not defined:

```yaml Incorrect example
sourceDescriptions:
  - name: cafe-api
    type: openapi
    url: cafe.yaml
workflows:
  - workflowId: place-order
    steps:
      - stepId: create-order
        operationPath: '{$sourceDescriptions.bakery-api.url}#/paths/~1orders/post'
```

Example of an **incorrect** `channelPath` that references no source description:

```yaml Incorrect example
sourceDescriptions:
  - name: order-events
    type: asyncapi
    url: order-events.yaml
workflows:
  - workflowId: place-order
    steps:
      - stepId: wait-for-order
        channelPath: orderReady
        action: receive
```

Example of a **correct** reference to a defined source description:

```yaml Correct example
sourceDescriptions:
  - name: cafe-api
    type: openapi
    url: cafe.yaml
workflows:
  - workflowId: place-order
    steps:
      - stepId: create-order
        operationPath: '{$sourceDescriptions.cafe-api.url}#/paths/~1orders/post'
```

Example of a **correct** `channelPath` that references a source description:

```yaml Correct example
sourceDescriptions:
  - name: order-events
    type: asyncapi
    url: order-events.yaml
workflows:
  - workflowId: place-order
    steps:
      - stepId: wait-for-order
        channelPath: '{$sourceDescriptions.order-events.url}#/channels/orderReady'
        action: receive
```

## Related rules

- [sourceDescription-name-unique](./sourceDescription-name-unique.md)
- [sourceDescriptions-not-empty](./sourceDescriptions-not-empty.md)
- [spec-step-channelPath-asyncapi](./spec-step-channelPath-asyncapi.md)
- [spec-step-dependsOn-defined](./spec-step-dependsOn-defined.md)
- [workflow-dependsOn](./workflow-dependsOn.md)

## Resources

- [Rule source](https://github.com/Redocly/redocly-cli/blob/main/packages/core/src/rules/arazzo/spec-sourceDescriptions-defined.ts)

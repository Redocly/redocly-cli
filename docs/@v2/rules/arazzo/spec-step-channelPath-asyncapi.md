---
seo:
  description: Require the channelPath field in an Arazzo step to reference an AsyncAPI source description with the spec-step-channelPath-asyncapi rule.
---

# spec-step-channelPath-asyncapi

The `channelPath` of a step must reference an AsyncAPI source description.

| Arazzo | Compatibility |
| ------ | ------------- |
| 1.0.x  | ❌            |
| 1.1.x  | ✅            |

## Design principles

Arazzo 1.1.0 adds the `channelPath` field to a step.
The field references a channel, and the Arazzo specification requires one of the source descriptions to describe that channel.
Only an AsyncAPI description has channels.
An OpenAPI description or another Arazzo description cannot describe one, so a tool has nothing to send to or receive from.

The `spec-step-channelPath-asyncapi` rule reports a `channelPath` that names a source description with the `openapi` or the `arazzo` type.

For a source description without a `type`, the rule reads the type from the file of the source description.
The rule skips a source description of an unknown type, because it can still be an AsyncAPI description.
The [sourceDescription-type](./sourceDescription-type.md) rule reports an unknown `type`.

The rule does not check that the channel exists in the AsyncAPI description.
The [spec-sourceDescriptions-defined](./spec-sourceDescriptions-defined.md) rule reports a `channelPath` that names no source description, or one that is not defined.

## Configuration

| Option   | Type   | Description                                                                                 |
| -------- | ------ | ------------------------------------------------------------------------------------------- |
| severity | string | Possible values: `off`, `warn`, `error`. Default: `error` (in `recommended` configuration). |

An example configuration:

```yaml
rules:
  spec-step-channelPath-asyncapi: error
```

## Examples

Given the following configuration:

```yaml
rules:
  spec-step-channelPath-asyncapi: error
```

Example of an **incorrect** step with a `channelPath` that references an OpenAPI source description:

```yaml Incorrect example
sourceDescriptions:
  - name: cafe-api
    type: openapi
    url: openapi.yaml
workflows:
  - workflowId: welcome-new-customer
    steps:
      - stepId: await-signup
        channelPath: '{$sourceDescriptions.cafe-api.url}#/channels/customerSignedUp'
        action: receive
```

Example of a **correct** step with a `channelPath` that references an AsyncAPI source description:

```yaml Correct example
sourceDescriptions:
  - name: cafe-api
    type: openapi
    url: openapi.yaml
  - name: account-events
    type: asyncapi
    url: asyncapi.yaml
workflows:
  - workflowId: welcome-new-customer
    steps:
      - stepId: await-signup
        channelPath: '{$sourceDescriptions.account-events.url}#/channels/customerSignedUp'
        action: receive
```

## Related rules

- [sourceDescription-type](./sourceDescription-type.md)
- [spec-sourceDescriptions-defined](./spec-sourceDescriptions-defined.md)
- [spec-step-mutually-exclusive-fields](./spec-step-mutually-exclusive-fields.md)

## Resources

- [Rule source](https://github.com/Redocly/redocly-cli/blob/main/packages/core/src/rules/arazzo/spec-step-channelPath-asyncapi.ts)
- [Step Object](https://spec.openapis.org/arazzo/latest.html#step-object) in the Arazzo specification

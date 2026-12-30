---
seo:
  description: Verify that the operationId of an Arazzo step resolves to an operation in an OpenAPI or AsyncAPI source description with spec-step-operationId-resolved.
---

# spec-step-operationId-resolved

The `operationId` of a step must resolve to an operation in a source description.

| Arazzo | Compatibility |
| ------ | ------------- |
| 1.x    | ✅            |

## Design principles

The Arazzo specification defines the `operationId` of a step as the name of an existing, resolvable operation in one of the `sourceDescriptions`.
A step that names an operation that does not exist cannot be executed.
A typo in the `operationId`, or an operation renamed in the API description, otherwise stays unnoticed until the workflow runs.

When a description has more than one source description with a type other than `arazzo`, the specification requires the `$sourceDescriptions.<name>.<operationId>` form.
A step then never depends on which source description happens to define the operation.

For a source description without a `type`, the `spec-step-operationId-resolved` rule first reads the type from the file of the source description.
It then loads each source description with the `openapi` or `asyncapi` type and reads its operation IDs:

- In an OpenAPI description, the `operationId` of the operations under `paths`.
- In an AsyncAPI 2 description, the `operationId` of the operations under `channels`.
  The traits of an operation apply in order, so the `operationId` of the last trait that sets one replaces it.
- In an AsyncAPI 3 description, the keys of the `operations` map.

It reports a step when:

- The `operationId` is not defined in any of the source descriptions.
- The `operationId` is a plain name, and the `sourceDescriptions` list has more than one source description with a type other than `arazzo`.
  Use the `$sourceDescriptions.<name>.<operationId>` form to pick one, also when only one of them defines the operation.
- The `operationId` uses the `$sourceDescriptions.<name>.<operationId>` form, and the source description `<name>` does not define the operation.
- The `operationId` uses the `$sourceDescriptions.<name>.<operationId>` form, and `<name>` is not in the `sourceDescriptions` list.

The rule also accepts the `<name>.<operationId>` short form that Respect supports in addition to the specification.

The rule does not check that the operation exists when it cannot load the file of the source description.
The same applies to a file with a specification version that Redocly CLI does not support.

## Configuration

| Option   | Type   | Description                                                                                 |
| -------- | ------ | ------------------------------------------------------------------------------------------- |
| severity | string | Possible values: `off`, `warn`, `error`. Default: `error` (in `recommended` configuration). |

An example configuration:

```yaml
rules:
  spec-step-operationId-resolved: error
```

## Examples

Given the following configuration:

```yaml
rules:
  spec-step-operationId-resolved: error
```

And a `cafe.yaml` OpenAPI description that defines the `listMenuItems` operation.

Example of an **incorrect** step that names an operation the source description does not define:

```yaml Incorrect example
sourceDescriptions:
  - name: cafe-api
    type: openapi
    url: cafe.yaml
workflows:
  - workflowId: place-order
    steps:
      - stepId: list-menu-items
        operationId: listMenu
```

Given a `cafe-events.yaml` AsyncAPI description that defines the `sendCustomerSignedUp` operation, example of an **incorrect** step that names an operation it does not define:

```yaml Incorrect example
sourceDescriptions:
  - name: cafe-events
    type: asyncapi
    url: cafe-events.yaml
workflows:
  - workflowId: sign-up-customer
    steps:
      - stepId: send-customer-signed-up
        operationId: sendCustomerSignup
        action: send
```

Example of an **incorrect** step that uses a plain `operationId` in a description with several source descriptions:

```yaml Incorrect example
sourceDescriptions:
  - name: cafe-api
    type: openapi
    url: cafe.yaml
  - name: cafe-events
    type: asyncapi
    url: cafe-events.yaml
workflows:
  - workflowId: place-order
    steps:
      - stepId: list-menu-items
        operationId: listMenuItems
```

Example of **correct** steps:

```yaml Correct example
sourceDescriptions:
  - name: cafe-api
    type: openapi
    url: cafe.yaml
workflows:
  - workflowId: place-order
    steps:
      - stepId: list-menu-items
        operationId: listMenuItems
      - stepId: list-menu-items-again
        operationId: $sourceDescriptions.cafe-api.listMenuItems
```

## Related rules

- [spec-step-mutually-exclusive-fields](./spec-step-mutually-exclusive-fields.md)
- [sourceDescription-type](./sourceDescription-type.md)
- [workflow-dependsOn](./workflow-dependsOn.md)

## Resources

- [Rule source](https://github.com/Redocly/redocly-cli/blob/main/packages/core/src/rules/arazzo/spec-step-operationId-resolved.ts)
- [Step Object in the Arazzo specification](https://spec.openapis.org/arazzo/v1.0.1.html#step-object)

---
seo:
  description: Require Arazzo Reusable Object references in parameters, onSuccess, and onFailure to match components with spec-reusableObject-reference-defined.
---

# spec-reusableObject-reference-defined

The `reference` of a Reusable Object must link to a component of the right kind defined in `components`.

| Arazzo | Compatibility |
| ------ | ------------- |
| 1.0.x  | ✅            |
| 1.1.x  | ✅            |

## Design principles

A Reusable Object reuses a parameter or an action defined in `components` instead of repeating it.
The Arazzo specification requires the `reference` to link to a component of the current Arazzo document.
The kind of the component depends on the list the Reusable Object is in:

- In `parameters`, it must be a parameter: `$components.parameters.<name>`.
- In `onSuccess` and `successActions`, it must be a success action: `$components.successActions.<name>`.
- In `onFailure` and `failureActions`, it must be a failure action: `$components.failureActions.<name>`.

A tool cannot run a step with a parameter or an action that does not exist.

The `spec-reusableObject-reference-defined` rule reports a `reference` that has another form, such as `$components.successActions.notify` in `parameters`, and a `reference` to a component that is not defined.
The [spec-no-invalid-runtime-expressions](./spec-no-invalid-runtime-expressions.md) rule reports a `reference` that is not a valid runtime expression, such as `{$components.parameters.page}`, so this rule skips it.

## Configuration

| Option   | Type   | Description                                                                                 |
| -------- | ------ | ------------------------------------------------------------------------------------------- |
| severity | string | Possible values: `off`, `warn`, `error`. Default: `error` (in `recommended` configuration). |

An example configuration:

```yaml
rules:
  spec-reusableObject-reference-defined: error
```

## Examples

Given the following configuration:

```yaml
rules:
  spec-reusableObject-reference-defined: error
```

Example of an **incorrect** step that references a parameter that is not defined, and a success action in its `parameters`:

```yaml Incorrect example
workflows:
  - workflowId: place-order
    steps:
      - stepId: get-order
        operationId: cafe-api.getOrderById
        parameters:
          - reference: $components.parameters.api-key
          - reference: $components.successActions.check-order
components:
  successActions:
    check-order:
      name: check-order
      type: goto
      stepId: get-order
```

Example of a **correct** step that references a parameter and a success action defined in `components`:

```yaml Correct example
workflows:
  - workflowId: place-order
    steps:
      - stepId: get-order
        operationId: cafe-api.getOrderById
        parameters:
          - reference: $components.parameters.api-key
        onSuccess:
          - reference: $components.successActions.check-order
components:
  parameters:
    api-key:
      name: X-API-Key
      in: header
      value: $inputs.apiKey
  successActions:
    check-order:
      name: check-order
      type: goto
      stepId: get-order
```

## Related rules

- [parameters-unique](./parameters-unique.md)
- [spec-no-invalid-runtime-expressions](./spec-no-invalid-runtime-expressions.md)
- [step-onSuccess-unique](./step-onSuccess-unique.md)
- [step-onFailure-unique](./step-onFailure-unique.md)

## Resources

- [Rule source](https://github.com/Redocly/redocly-cli/blob/main/packages/core/src/rules/arazzo/spec-reusableObject-reference-defined.ts)
- [Reusable Object](https://spec.openapis.org/arazzo/latest.html#reusable-object) and [Components Object](https://spec.openapis.org/arazzo/latest.html#components-object) in the Arazzo specification

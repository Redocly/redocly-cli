---
slug: /docs/cli/rules/oas/spec-no-invalid-link-operations
---

# spec-no-invalid-link-operations

Checks that each Link Object identifies one valid operation.

| OAS | Compatibility |
| --- | ------------- |
| 2.0 | ❌            |
| 3.0 | ✅            |
| 3.1 | ✅            |
| 3.2 | ✅            |

The OpenAPI Specification says: “A linked operation MUST be identified using either an `operationRef` or `operationId`.”
The fields are mutually exclusive.
An `operationId` must match an operation in the API description, and an `operationRef` must point to an Operation Object.

This rule checks Links in responses and `components.links`.
It recognizes operations in paths, callbacks, webhooks, and referenced documents.
In OpenAPI 3.2, it also recognizes `query` and `additionalOperations` operations.

The rule resolves same-document and relative `operationRef` values.
An absolute URL is not fetched or checked, so linting does not make a network request for it.
[no-unresolved-refs](../common/no-unresolved-refs.md) reports unresolved same-document and relative references.

Relative references resolve from the source file location.
The rule does not adjust resolution for an OpenAPI 3.2 `$self` URI that differs from that location.

The default setting in the `spec` and `recommended` rulesets is `error`.
The `minimal` ruleset sets the severity to `warn`.

## Examples

Given this configuration:

```yaml
rules:
  spec-no-invalid-link-operations: error
```

This Link is incorrect because it does not identify an operation:

```yaml
links:
  getPet: {}
```

This Link is incorrect because `fetchPet` does not match an operation in the description:

```yaml
links:
  getPet:
    operationId: fetchPet
```

This Link is correct because `getPet` matches an operation's `operationId`:

```yaml
paths:
  /pets/{petId}:
    get:
      operationId: getPet
      responses:
        '200':
          description: OK
          links:
            getPet:
              operationId: getPet
```

## Related rules

- [operation-operationId-unique](./operation-operationId-unique.md)
- [no-unresolved-refs](../common/no-unresolved-refs.md)

## Resources

- [Rule source](https://github.com/Redocly/redocly-cli/blob/main/packages/core/src/rules/oas3/spec-no-invalid-link-operations.ts)
- [Links docs](https://redocly.com/docs/openapi-visual-reference/links/)

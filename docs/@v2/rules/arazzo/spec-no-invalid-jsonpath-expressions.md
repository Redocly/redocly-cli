---
seo:
  description: Validate RFC 9535 JSONPath syntax in Arazzo criteria, selector objects, and payload replacements with the spec-no-invalid-jsonpath-expressions rule.
---

# spec-no-invalid-jsonpath-expressions

Requires the JSONPath expressions of an Arazzo description to follow the JSONPath syntax defined in RFC 9535.

| Arazzo | Compatibility |
| ------ | ------------- |
| 1.x    | ✅            |

## Design principles

A JSONPath expression, such as `$.items[*]`, selects values from structured data, for example a response body.
The Arazzo specification requires an expression of the `jsonpath` type to conform to [RFC 9535](https://www.rfc-editor.org/rfc/rfc9535).
A value that does not follow that syntax selects nothing, so a tool that runs the workflow fails the criterion or cannot read the value.

The `spec-no-invalid-jsonpath-expressions` rule checks the syntax of these fields:

- the `condition` of a criterion with `type: jsonpath`
- the `selector` of a selector object with `type: jsonpath` (Arazzo 1.1)
- the `target` of a payload replacement with `targetSelectorType: jsonpath` (Arazzo 1.1)

A common mistake is a comparison written after a query, such as `$.access_token != null`.
A JSONPath expression is a query: it starts with `$` and continues with segments, and a comparison is valid only inside a filter selector.
A `jsonpath` criterion passes when the query selects at least one value.
A filter that only compares a field with `null`, such as `$[?@.access_token != null]`, also passes when the field is missing.
In RFC 9535, a missing value is not equal to `null`.
To check that the field exists and is not `null`, write `$[?@.access_token && @.access_token != null]`, or use a `simple` condition, such as `$response.body#/access_token != null`.

The rule does not check:

- An expression with an embedded runtime expression in curly braces, such as `$[?@.status == "{$inputs.status}"]`.
  A tool replaces the runtime expression with its value when the workflow runs, so the final JSONPath expression is not known before that.
- An expression of a type with the `draft-goessner-dispatch-jsonpath-00` version, which has its own syntax.
- The types of the function arguments and results, such as a `length()` call used as a filter without a comparison.
- A selector object nested inside the `payload` of a request body, such as `payload.orderId`.
  The rule checks only a `payload` that is itself a selector object.

## Configuration

| Option   | Type   | Description                                                                                 |
| -------- | ------ | ------------------------------------------------------------------------------------------- |
| severity | string | Possible values: `off`, `warn`, `error`. Default: `error` (in `recommended` configuration). |

An example configuration:

```yaml
rules:
  spec-no-invalid-jsonpath-expressions: error
```

## Examples

Given the following configuration:

```yaml
rules:
  spec-no-invalid-jsonpath-expressions: error
```

Example of **incorrect** JSONPath expressions:

```yaml Incorrect example
workflows:
  - workflowId: place-order
    steps:
      - stepId: create-order
        operationId: createOrder
        successCriteria:
          - context: $response.body
            condition: $.id != null
            type: jsonpath
```

Example of **correct** JSONPath expressions:

```yaml Correct example
workflows:
  - workflowId: place-order
    steps:
      - stepId: create-order
        operationId: createOrder
        successCriteria:
          - context: $response.body
            condition: $[?@.id && @.id != null]
            type: jsonpath
```

## Related rules

- [spec-no-invalid-runtime-expressions](./spec-no-invalid-runtime-expressions.md)
- [criteria-unique](./criteria-unique.md)
- [no-criteria-xpath](../respect/no-criteria-xpath.md)

## Resources

- [Rule source](https://github.com/Redocly/redocly-cli/blob/main/packages/core/src/rules/arazzo/spec-no-invalid-jsonpath-expressions.ts)
- [Criterion Object](https://spec.openapis.org/arazzo/latest.html#criterion-object) in the Arazzo specification
- [RFC 9535: JSONPath](https://www.rfc-editor.org/rfc/rfc9535)

---
slug: /docs/cli/rules/oas/request-contains-parameter
---

# request-contains-parameter

Requires that operations define the specified parameters.

| OAS | Compatibility |
| --- | ------------- |
| 2.0 | ✅            |
| 3.0 | ✅            |
| 3.1 | ✅            |
| 3.2 | ✅            |

## API design principles

In some cases, it is important to design an API so that every request carries specific parameters.
A common example is a request ID header for tracing.
The `request-contains-parameter` rule helps achieve the desired consistency across all or some operations in an API.

A parameter defined on the path item counts for every operation of that path.

The rule also checks the operations of callbacks and webhooks.
To exclude a callback, list its expression, such as `{$request.query.callbackUrl}`, in `excludedPaths`, separately from the path that holds it.
To exclude a webhook, list its name.

## Configuration

| Option     | Type                                    | Description                                            |
| ---------- | --------------------------------------- | ------------------------------------------------------ |
| severity   | string                                  | **REQUIRED.** Possible values: `off`, `warn`, `error`. |
| parameters | [[Parameter object](#parameter-object)] | **REQUIRED.** List of the expected parameters.         |

### Parameter object

| Option        | Type     | Description                                                                                                                |
| ------------- | -------- | -------------------------------------------------------------------------------------------------------------------------- |
| name          | string   | **REQUIRED.** The name of the parameter. A `header` name is case-insensitive.                                              |
| in            | string   | **REQUIRED.** The location of the parameter, for example `header` or `query`.                                              |
| methods       | [string] | List of HTTP methods (case-insensitive) whose operations must define the parameter. If not provided, every operation must. |
| excludedPaths | [string] | List of paths to exclude from the check. Use exact path strings (e.g. `/health`). Default **[]**.                          |

The same parameter can be listed several times, each time with its own `methods` and `excludedPaths`.

An example configuration:

```yaml
rules:
  request-contains-parameter:
    severity: error
    parameters:
      - name: X-Request-Id
        in: header
      - name: X-User-Id
        in: header
        methods:
          - get
        excludedPaths:
          - /health
```

## Examples

Given this configuration:

```yaml
rules:
  request-contains-parameter:
    severity: error
    parameters:
      - name: X-Request-Id
        in: header
      - name: X-User-Id
        in: header
        methods:
          - get
        excludedPaths:
          - /health
```

Example of an **incorrect** operation:

```yaml
paths:
  /orders:
    get:
      parameters:
        - name: X-Request-Id
          in: header
          schema:
            type: string
```

Example of a **correct** operation:

```yaml
paths:
  /orders:
    parameters:
      - name: X-Request-Id
        in: header
        schema:
          type: string
    get:
      parameters:
        - name: X-User-Id
          in: header
          schema:
            type: string
  /health:
    get:
      parameters:
        - name: X-Request-Id
          in: header
          schema:
            type: string
```

## Related rules

- [response-contains-header](./response-contains-header.md)
- [operation-parameters-unique](./operation-parameters-unique.md)
- [configurable rules](../configurable-rules.md)

## Resources

- [Rule source](https://github.com/Redocly/redocly-cli/blob/main/packages/core/src/rules/common/request-contains-parameter.ts)
- [Parameter docs](https://redocly.com/docs/openapi-visual-reference/parameter/)

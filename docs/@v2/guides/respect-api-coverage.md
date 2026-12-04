---
seo:
  title: How Respect measures API coverage
  description: Follow an example to see how the --coverage option of the respect command counts operations, parameters, schema properties, and response codes.
---

# How Respect measures API coverage

The [`respect` command](../commands/respect.md) runs the workflows of an Arazzo description against a real API.
With the `--coverage` option, it also displays how much of the OpenAPI description those workflows reached.
This page follows an example with numbers small enough to check by hand.

{% admonition type="warning" name="Experimental" %}
The `--coverage` option is experimental.
Its output may change in future releases.
{% /admonition %}

## Coverage items and categories

Respect lists everything that the OpenAPI description documents, the same way a test runner lists the lines of your code.
Each item of the list is either covered, because a step reached it, or not covered.
A number such as `3/5` means 3 covered items out of 5 documented ones.

The items are in four categories:

| Category          | An item is                                                          | It is covered when                                                             |
| ----------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Operations        | A method of a path, such as `GET /menu`.                            | A step calls the operation and receives a response.                            |
| Parameters        | A path, query, querystring, or header parameter of an operation.    | A step that calls the operation sends the parameter.                           |
| Schema properties | A property of a JSON request body or response body of an operation. | A step sends the property in the request body, or receives it in the response. |
| Response codes    | A response of an operation, such as `200` or `404`.                 | A step that calls the operation receives that status.                          |

Every parameter, schema property, and response code belongs to one operation.
This rule explains most of the numbers on this page.

## The example API

The examples use the following description, saved as `cafe.yaml`.
It has three operations: one for `/menu` and two for `/orders/{orderId}`.

```yaml
openapi: 3.1.0
info:
  title: Cafe
  version: 1.0.0
servers:
  - url: https://cafe.example.com
paths:
  /menu:
    get:
      operationId: listMenuItems
      parameters:
        - name: limit
          in: query
          schema:
            type: integer
      responses:
        '200':
          description: The menu.
          content:
            application/json:
              schema:
                type: object
                properties:
                  items:
                    type: array
                    items:
                      type: object
                      properties:
                        id:
                          type: string
                        name:
                          type: string
  /orders/{orderId}:
    parameters:
      - name: orderId
        in: path
        required: true
        schema:
          type: string
    get:
      operationId: getOrder
      parameters:
        - name: fields
          in: query
          schema:
            type: string
      responses:
        '200':
          description: The order.
          content:
            application/json:
              schema:
                type: object
                properties:
                  id:
                    type: string
                  status:
                    type: string
        '404':
          $ref: '#/components/responses/Problem'
    delete:
      operationId: deleteOrder
      parameters:
        - name: force
          in: query
          schema:
            type: boolean
      responses:
        '204':
          description: The order is deleted.
        '404':
          $ref: '#/components/responses/Problem'
components:
  responses:
    Problem:
      description: A problem.
      content:
        application/json:
          schema:
            type: object
            properties:
              title:
                type: string
              detail:
                type: string
```

The description documents the following items:

| Operation                  | Parameters          | Response codes | Schema properties                                       |
| -------------------------- | ------------------- | -------------- | ------------------------------------------------------- |
| `GET /menu`                | `limit`             | `200`          | `items`, `items[].id`, `items[].name`                   |
| `GET /orders/{orderId}`    | `orderId`, `fields` | `200`, `404`   | `id`, `status` of `200`, and `title`, `detail` of `404` |
| `DELETE /orders/{orderId}` | `orderId`, `force`  | `204`, `404`   | `title`, `detail` of `404`                              |
| **3 operations**           | **5 parameters**    | **5 codes**    | **9 properties**                                        |

Note the following about the counts in the table:

- The `orderId` parameter is defined once, for the path.
  Both operations of the path use it, so it is counted twice.
- The `Problem` response is defined once, in `components`.
  Two operations return it, so its `404` code and its two properties are counted for each of them.
- In `items[].id`, `[]` stands for the items of a list, so `items[].id` is the `id` of every item of `items`.

## Example 1: one step

The following Arazzo description, saved as `cafe.arazzo.yaml`, has one step.
The step calls `GET /menu` with the `limit` parameter.

```yaml
arazzo: 1.0.1
info:
  title: Cafe checks
  version: 1.0.0
sourceDescriptions:
  - name: cafe
    type: openapi
    url: cafe.yaml
workflows:
  - workflowId: check-cafe
    steps:
      - stepId: list-menu-items
        operationId: listMenuItems
        parameters:
          - in: query
            name: limit
            value: 1
```

Run it with the `--coverage` option:

```bash
npx @redocly/cli@latest respect cafe.arazzo.yaml --coverage
```

The API responds with the status `200` and the following body:

```json
{ "items": [{ "id": "prd_1", "name": "Latte" }] }
```

After the summary of the run, Respect prints the coverage:

```bash
API coverage of cafe (cafe.arazzo.yaml)
  operations         ██████░░░░░░░░░░░░░░   33%    1/3
  parameters         ████░░░░░░░░░░░░░░░░   20%    1/5
  schema properties  ██████░░░░░░░░░░░░░░   33%    3/9
  response codes     ████░░░░░░░░░░░░░░░░   20%    1/5

  Run with --verbose to see what is not covered in every operation.
```

Each number comes from that one request:

- Operations, `1/3`: the step called `GET /menu`.
- Parameters, `1/5`: the step sent `limit`.
- Schema properties, `3/9`: the response body had `items`, and its item had `id` and `name`.
- Response codes, `1/5`: the API responded with `200`.

A percentage is rounded down, so 1 of 3 is `33%`.

## Example 2: a second step

Add the following step to the `check-cafe` workflow.
The step asks for an order that doesn't exist:

```yaml
- stepId: get-unknown-order
  operationId: getOrder
  parameters:
    - in: path
      name: orderId
      value: ord_unknown
    - in: query
      name: fields
      value: status
  successCriteria:
    - condition: $statusCode == 404
```

The API responds with the status `404` and the following body:

```json
{ "title": "Order not found" }
```

The coverage grows in every category:

```bash
API coverage of cafe (cafe.arazzo.yaml)
  operations         █████████████░░░░░░░   66%    2/3
  parameters         ████████████░░░░░░░░   60%    3/5
  schema properties  ████████░░░░░░░░░░░░   44%    4/9
  response codes     ████████░░░░░░░░░░░░   40%    2/5

  Run with --verbose to see what is not covered in every operation.
```

The second step added the following items:

- Operations, `2/3`: `GET /orders/{orderId}`.
  An error response covers the operation too, because the step called the operation and the API responded.
- Parameters, `3/5`: `orderId` and `fields` of `GET /orders/{orderId}`.
  The `orderId` of `DELETE /orders/{orderId}` is still not covered, because no step called `DELETE`.
- Schema properties, `4/9`: `title` in the `404` response of `GET /orders/{orderId}`.
  The body had no `detail`, so `detail` is not covered.
- Response codes, `2/5`: the `404` of `GET /orders/{orderId}`.
  The `404` of `DELETE /orders/{orderId}` is a different item, and it is still not covered.

## See what is not covered

Add the `--verbose` option to see the items that no step reached:

```bash
npx @redocly/cli@latest respect cafe.arazzo.yaml --coverage --verbose
```

After the coverage numbers, Respect prints a table for the API description:

```bash
┌────────────────────────────┬─────────────────────────────────────────────────────┐
│ Operations of cafe         │ Not covered                                         │
│                            ├────────────────┬────────────────┬───────────────────┤
│                            │ Parameters     │ Response codes │ Schema properties │
├────────────────────────────┼────────────────┼────────────────┼───────────────────┤
│ ✓ /menu GET                │                │                │                   │
│   listMenuItems            │                │                │                   │
│ ✓ /orders/{orderId} GET    │                │ 200            │ id (200)          │
│   getOrder                 │                │                │ status (200)      │
│                            │                │                │ detail (404)      │
│ x /orders/{orderId} DELETE │ force (query)  │ 204            │ all 2             │
│   deleteOrder              │ orderId (path) │ 404            │                   │
└────────────────────────────┴────────────────┴────────────────┴───────────────────┘
```

Read the table one operation at a time:

- `/menu GET` has nothing left, because the steps covered every item of the operation.
- A step called `/orders/{orderId} GET`, but only with an unknown order.
  The `200` response and its two properties are left, and so is `detail` of the `404` response.
- The table marks `/orders/{orderId} DELETE` with `x`, because no step called it.
  Every item of such an operation is not covered.
  The table lists its parameters and response codes, and gives only the number of its schema properties: `all 2`.

The table also shows what to test next.
A step that gets an existing order covers `200`, `id`, and `status`.
A step that deletes an order covers the last operation.

## Rules to remember

- Every item belongs to an operation, and the number of a category is the sum of the items of all operations.
- A parameter, a response, or a schema that several operations share counts once for each of them.
- An item is covered only by a step that calls its operation.
- An item is covered once, no matter how many steps reach it.
- Covered means reached, not checked.
  A step covers what it sends and receives, even when its checks fail.
- A percentage is rounded down.

Respect doesn't count some items, such as cookie parameters and the properties of XML bodies.
The [API coverage](../commands/respect.md#api-coverage) section of the `respect` command lists them, and describes the coverage data in the JSON logs.

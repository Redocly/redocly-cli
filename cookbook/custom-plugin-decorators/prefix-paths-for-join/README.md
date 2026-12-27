# Prefix paths and operation IDs before `join`

Authors:

- [`@tatomyr`](https://github.com/tatomyr), Andrew Tatomyr (Redocly)

## What this does and why

`redocly join` combines API descriptions without changing them, so it fails when two of them hold the same path or the same `operationId`.
This is common for microservices: each service has a `/health` path with the `getHealth` operation, and only the server URL tells the services apart.

```text
Conflict on paths => /health : get in files: orders.yaml,menu.yaml
Conflict on paths => operationIds : getHealth in files: orders.yaml,menu.yaml
Please fix conflicts before running join.
```

This decorator makes the paths and the operation IDs of each API description unique before the join.
It takes a `prefix` option, and does the following:

- It adds the prefix to each path: `/health` becomes `/orders/health`.
- It removes the prefix from the end of each server URL that ends with it: `https://api.cafe.redocly.com/orders` becomes `https://api.cafe.redocly.com`.
  The full URL of an operation on such a server stays the same.
- It adds the prefix to each `operationId`, also to the `operationId` of each link: `getHealth` becomes `ordersGetHealth`.

## Code

The following snippet shows the main part of the decorator, and the full code is in [`prefix-paths.js`](./prefix-paths.js):

```js
const PrefixPathsAndOperationIds = ({ prefix }) => {
  // ...
  return {
    Server: {
      enter(server) {
        if (server.url?.endsWith(`/${prefix}`)) {
          server.url = server.url.slice(0, -`/${prefix}`.length);
        }
      },
    },
    Paths: {
      leave(paths) {
        const pathItems = Object.entries(paths);
        for (const [path] of pathItems) {
          delete paths[path];
        }
        for (const [path, pathItem] of pathItems) {
          paths[`/${prefix}${path}`] = pathItem;
        }
      },
    },
    Operation: {
      enter(operation) {
        if (operation.operationId) {
          operation.operationId = prefixOperationId(operation.operationId);
        }
      },
    },
    // ...
  };
};
```

Put the `prefix-paths.js` file alongside your `redocly.yaml` file.
In `redocly.yaml`, set the prefix of each API, and the `output` file that `bundle` writes for it:

```yaml
plugins:
  - ./prefix-paths.js

apis:
  orders:
    root: orders.yaml
    output: dist/orders.yaml
    decorators:
      prefix-paths/paths-and-operation-ids:
        prefix: orders
  menu:
    root: menu.yaml
    output: dist/menu.yaml
    decorators:
      prefix-paths/paths-and-operation-ids:
        prefix: menu
```

The `join` command does not apply decorators, so bundle the API descriptions first, and then join the bundles.
Without arguments, `bundle` writes every API of `redocly.yaml` to its `output` file:

```bash
redocly bundle
redocly join dist/orders.yaml dist/menu.yaml --output openapi.yaml
```

## Examples

Before the change, two API descriptions based on the [Redocly Cafe API](https://cafe.redocly.com/openapi/cafe), [`orders.yaml`](./orders.yaml) and [`menu.yaml`](./menu.yaml).
They differ in the title, the server URL, and the tag:

```yaml
openapi: 3.2.0
info:
  title: Redocly Cafe orders
  version: 1.0.0
servers:
  - url: https://api.cafe.redocly.com/orders
paths:
  /health:
    get:
      summary: Get the status of the service
      operationId: getHealth
      tags:
        - Orders
      responses:
        '200':
          description: OK
```

After the two commands have been run, `openapi.yaml` holds both operations:

```yaml
openapi: 3.2.0
info:
  title: Redocly Cafe orders
  version: 1.0.0
servers:
  - url: https://api.cafe.redocly.com
tags:
  - name: Orders
    summary: Orders
  - name: Menu
    summary: Menu
paths:
  /orders/health:
    get:
      summary: Get the status of the service
      operationId: ordersGetHealth
      tags:
        - Orders
      responses:
        '200':
          description: OK
  /menu/health:
    get:
      summary: Get the status of the service
      operationId: menuGetHealth
      tags:
        - Menu
      responses:
        '200':
          description: OK
components: {}
```

## References

- [`join` command](https://redocly.com/docs/cli/commands/join)
- [Custom decorators in plugins](https://redocly.com/docs/cli/custom-plugins/custom-decorators)
- [Decorators of one API in `redocly.yaml`](https://redocly.com/docs/cli/configuration/reference/apis)
- [The issue where this approach was first shared](https://github.com/Redocly/redocly-cli/issues/1403)

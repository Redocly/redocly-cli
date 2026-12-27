---
slug: /docs/cli/rules/oas/component-name-unique
---

# component-name-unique

Verifies component names are unique.

| OAS | Compatibility |
| --- | ------------- |
| 2.0 | ❌            |
| 3.0 | ✅            |
| 3.1 | ✅            |
| 3.2 | ✅            |

## API design principles

When generating code based on an OpenAPI description, there are various different problems when component names are not
unique through the whole spec.

- schema: The code generator creates a class for each schema.
  If they are not uniquely named, the generator appends numbers. These numbers are non-deterministic.
  By adding a new schema with the same component name it could change the name (appended number) of another one.
- parameter: The code generator creates a class for each parameter.
  If they are not uniquely named, the generator appends numbers. These numbers are non-deterministic.
  By adding a new parameter with the same component name it could change the name (appended number) of another one.
- response: The code generator tends to reuse the first one and drops the other ones with the same component name.
- requestBody: The code generator tends to reuse the first one and drops the other ones with the same component name.

This clearly is not optimal. Having unique component names prevents these problems.

## Configuration

| Option           | Type     | Description                                                                               |
| ---------------- | -------- | ----------------------------------------------------------------------------------------- |
| ignoreCase       | boolean  | Treats names that differ only in letter case as the same name. Default: `false`.          |
| ignoreSeparators | [string] | Characters that the rule ignores when it compares names. Default: `['-', '_', '.']`.      |
| parameters       | string   | Possible values: `off`, `warn`, `error`. Default: not set.                                |
| requestBodies    | string   | Possible values: `off`, `warn`, `error`. Default: not set.                                |
| responses        | string   | Possible values: `off`, `warn`, `error`. Default: not set.                                |
| schemas          | string   | Possible values: `off`, `warn`, `error`. Default: not set.                                |
| severity         | string   | Possible values: `off`, `warn`, `error`. Default: `off` (in `recommended` configuration). |
| strategy         | string   | Possible values: `basename`, `title`. Default: `basename`.                                |

An example configuration:

```yaml
rules:
  component-name-unique:
    schemas: error
    parameters: off
    responses: warn
    requestBodies: warn
    strategy: basename
```

### Component names strategy

The rule predicts the component names that `bundle` produces, so `strategy` must match the [`--component-names-strategy`](../../commands/bundle.md#configure-the-component-names-strategy) option you bundle with.

With the default `basename`, a schema pulled in from another file is named after the `$ref` fragment or the file name.
Two files both called `Order.yaml` therefore collide, and the rule reports them.

With `title`, the same schemas are named after their `title` field instead.
Two files called `Order.yaml` with the titles `Order model` and `Order request` become `OrderModel` and `OrderRequest`, so the rule no longer reports them.
Two schemas in differently named files that share a title do collide, and the rule reports those instead.

The `title` strategy applies to every schema that `bundle` renames.
Every `$ref` except those fully inside the root document.
A referenced schema that has no `title` can't be named under this strategy, and `bundle` fails without producing a file.
The rule reports these schemas, so you find them before bundling.
For the uniqueness check itself, such schemas still fall back to their file names, so a name collision is reported as well.

### Names that differ only in letter case or separators

Code generators often turn `menu-item`, `menu_item`, and `menu.item` into the same identifier.
By default, the rule ignores the `-`, `_`, and `.` characters when it compares names, so it reports these three names as not unique.
To ignore a different set of characters, set `ignoreSeparators` to a list of them.
To compare names with all their characters, set `ignoreSeparators` to `[]`.

To also report names that differ only in letter case, set `ignoreCase` to `true`.
With the default separators, the rule then reports `MenuItem` and `menu-item` as not unique.
Many code generators turn both names into the same class name.
Files named after these components can't exist side by side on a case-insensitive file system, such as the default file system on macOS and Windows.

The following configuration reports names that differ only in letter case, `-`, or `_`, and treats `menu.item` and `menuitem` as different names:

```yaml
rules:
  component-name-unique:
    severity: error
    ignoreCase: true
    ignoreSeparators: ['-', '_']
```

## Examples

Given this configuration:

```yaml
rules:
  component-name-unique: error
```

### Example of **incorrect** schema files

file1.yaml:

```yaml
components:
  schemas:
    FooSchema:
      type: object
      properties:
        field:
          $ref: './file2.yaml#/components/schemas/FooSchema'
```

file2.yaml:

```yaml
components:
  schemas:
    FooSchema:
      type: object
      properties:
        otherField:
          type: string
```

### Example of **correct** schema files

file1.yaml:

```yaml
components:
  schemas:
    FooSchema:
      type: object
      properties:
        field:
          $ref: './file2.yaml#/components/schemas/AnotherFooSchema'
```

file2.yaml:

```yaml
components:
  schemas:
    AnotherFooSchema:
      type: object
      properties:
        otherField:
          type: string
```

## Relates rules

- [Rule source](https://github.com/Redocly/redocly-cli/blob/main/packages/core/src/rules/oas3/component-name-unique.ts)
- [no-unused-components](./no-unused-components.md)

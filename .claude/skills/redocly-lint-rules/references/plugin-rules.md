# Custom plugin rules

Docs: [custom rules](https://redocly.com/docs/cli/custom-plugins/custom-rules).
Worked examples: [cookbook/custom-plugin-rules](https://github.com/Redocly/redocly-cli/tree/main/cookbook/custom-plugin-rules).
Visitor pattern: [docs](https://redocly.com/docs/cli/custom-plugins/visitor).

A plugin is a module.
Its default export is a **function** that returns the plugin object:

```js
export default function myPlugin() {
  return {
    id: 'my-plugin',
    rules: {
      oas3: {
        'schema-title-defined': SchemaTitleDefined,
      },
    },
  };
}
```

Rules are keyed by spec flavor: `oas2`, `oas3`, `async2`, `async3`, `arazzo1`, `overlay1`, `openrpc1`, and `graphql`.
Register the same rule under several flavors when the check applies to all of them.
Before you write a `graphql` rule, read [GraphQL rules](../SKILL.md#graphql-rules).

## Register and use

```yaml
# redocly.yaml
plugins:
  - ./my-plugin.js
rules:
  my-plugin/schema-title-defined: error
```

The config name of the rule is `<plugin id>/<rule name>`.
**Both halves are required.**
A plugin whose rules are absent from `rules:` is delivered and dead.

## The visitor pattern

A rule is a factory that returns a visitor object keyed by node type.
The walker traverses the document, resolves each `$ref`, and calls your hooks.
Never parse the document yourself, and never walk into it by hand.

Confirm each visitor key with the `inspect-node-types` command.
A key that is wrong or invented is never called, and nothing reports the mistake.
There is no `Reference` node, because a `$ref` and its target share the type of the target.
Watch the singular and the plural: the map of component schemas is `NamedSchemas`, and `NamedSchema` matches nothing.

Keep the rule small.
Express everything through the visitors that the walker gives you.
A plugin rule needs no traversal helper, no second walker, and no resolver of its own.
The walker already reaches every node of a type, and it resolves each `$ref` before `leave`.
Use another visitor key before you write a helper.

```js
function SchemaTitleDefined() {
  return {
    Schema: {
      enter(schema, ctx) {
        if (schema.type === 'object' && !schema.title) {
          ctx.report({
            message: 'Object schemas must define a title.',
            location: ctx.location.key(),
          });
        }
      },
    },
  };
}
```

- The hooks are `enter(node, ctx)`, `leave(node, ctx)`, and `skip(node, ctx)`.
  `leave` runs after the children, when every `$ref` is resolved.
  Write the hooks as an explicit object with `enter` and `leave` keys, as in the example.
- Keep state that crosses nodes in the factory scope.
  Collect in the `enter` hooks, and report in `Root.leave`.

## Scope with a nested visitor

A visitor key inside another visitor key runs only for the nodes of that type under the outer node.
It runs only for the first level of that type.
So `NamedSchemas: { Schema }` reaches each schema under `components.schemas`, and not the schemas inside their properties.
The walker lists the entries of a map when it enters the map, so it does not visit a node that another visitor adds later.
For example, it skips a schema that the bundler pulls in from another file.
The hook of a nested visitor gets the outer nodes as a third argument, `enter(node, ctx, parents)`.

Reach for the nesting before you record names in `Root.enter`, compare pointers, or test `ctx.parent`.
Those express the scope by hand, and the nesting expresses it in the shape of the visitor:

```js
function ComponentSchemaTitleDefined() {
  return {
    NamedSchemas: {
      Schema: {
        enter(schema, ctx) {
          if (!schema.title) {
            ctx.report({
              message: 'Component schemas must define a title.',
              location: ctx.location.key(),
            });
          }
        },
      },
    },
  };
}
```

Write a decorator the same way, but register it under `decorators` instead of `rules` in the plugin.
It changes the node in the hook instead of reporting.
The same scoping applies: a nested `Schema` under `NamedSchemas` tags the component schemas and leaves the nested ones and the bundled ones alone.

## The context object

Use only these fields.
The context is not the document, and it holds no path and no root.

| use                                 | for                                                            |
| ----------------------------------- | -------------------------------------------------------------- |
| `ctx.report({ message, location })` | report the problem                                             |
| `ctx.location.child([...])`         | point at one field                                             |
| `ctx.location.key()`                | point at the key of the node — a report location, not a string |
| `ctx.key`                           | the key of the node itself, as a value                         |
| `ctx.parent`                        | the parent node                                                |
| `ctx.resolve(ref)`                  | resolve a `$ref` to its target                                 |
| `ctx.rawNode`                       | the unresolved node, when you need the `$ref` itself           |
| `ctx.specVersion`                   | the spec version of the document                               |

There is no `ctx.document`, no `ctx.root`, and no `ctx.path`.
A rule that reads one of them throws.

**A rule that throws stops the whole document.**
Every finding from every rule is lost for that file, not only the findings of your rule.
So an invented context field costs much more than a rule that never reports.

`ctx.key` is the reason a method or a status code belongs on the node whose key varies.
Inside a `Responses` visitor, `ctx.key` is always `responses`, so `if (ctx.key !== 'delete') return` never passes.
That is the same error as a parent-key filter one level too high.

## Read resolved nodes, not raw children

Inside `enter`, a child that is a `$ref` is still a reference.
So `response.schema`, or the `name` of a parameter, is `undefined` for every member that is a `$ref`.
That turns into a false positive on an ordinary document.
A uniqueness check reports "duplicate name: undefined", and a required-field check reports a field that is present behind the reference.

Use one of these instead:

- report in `leave`, where every `$ref` below the node is resolved;
- visit the type of the child, so the walker gives you the resolved node;
- call `ctx.resolve(ref)`.

Prove the rule with a fixture whose members are `$ref`s.
A fixture with everything inline does not test this.

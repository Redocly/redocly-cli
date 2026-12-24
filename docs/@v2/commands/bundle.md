# `bundle`

## Introduction

API descriptions can grow and become difficult to manage, especially if several teams are collaborating on them.
It's a good practice to maintain the reusable parts as separate files, and include them in the main (root) API description by referencing them with `$ref`.
However, most OpenAPI tools don't support that multi-file approach, and require a single-file API description.

Redocly CLI can help you combine separate API description files (such as if you used the [`split`](./split.md) command) into one.
The `bundle` command pulls the relevant parts of an API description into a single file output in JSON or YAML format.
It supports OpenAPI, AsyncAPI, Arazzo, Overlay, and Open-RPC descriptions.

The `bundle` command differs from the [`join`](./join.md) command.
The `bundle` command takes a root API description file as input and follows the `$ref` mentions to include all the referenced components into a single output file.
All components are automatically resolved and included without requiring explicit definitions.
The `join` command can combine multiple OpenAPI files into a single unified API description file.

In an OpenAPI 3.2 description, a security requirement can name a security scheme by its URI: the bundle has the name of the bundled security scheme in its place.

The `bundle` command first executes preprocessors, then rules, then decorators.
[Overlays](#apply-overlays) are applied after the API description is bundled and before the decorators.

## Usage

```bash
redocly bundle <apis>...
redocly bundle <apis> [--remove-unused-components]
redocly bundle <apis> [--config=<path>]
redocly bundle <api> [--overlay=<path>]...
redocly bundle <apis>... -o <outputName> --ext <ext>
```

## Options

| Option                                  | Type     | Description                                                                                                                                                                                                                                               |
| --------------------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| apis                                    | [string] | List of API description root filenames or names assigned in the `apis` section of your Redocly configuration file. Default values are names defined in the `apis` section of your configuration file.                                                     |
| --config                                | string   | Specify the path to the [configuration file](#use-alternative-configuration-file).                                                                                                                                                                        |
| --dereferenced, -d                      | boolean  | Generate fully dereferenced bundle.                                                                                                                                                                                                                       |
| --ext                                   | string   | Specify the bundled file's extension. The possible values are `json`, `yaml`, or `yml`. The default value is `yaml`.                                                                                                                                      |
| --extends                               | [string] | Can be used in combination with `--lint` to [extend a specific configuration](./lint.md#extend-configuration). The default values are taken from the Redocly configuration file.                                                                          |
| --force, -f                             | boolean  | Generate a bundle output even when errors occur.                                                                                                                                                                                                          |
| --help                                  | boolean  | Show help.                                                                                                                                                                                                                                                |
| --keep-url-references, -k               | boolean  | Preserve absolute URL references.                                                                                                                                                                                                                         |
| --lint-config                           | string   | Specify the severity level for the configuration file. <br/> **Possible values:** `warn`, `error`, `off`. The default value is `warn`.                                                                                                                    |
| --component-renaming-conflicts-severity | string   | Specify the severity level for reporting when schemas are referenced with the same name but different content during bundling. <br/> **Possible values:** `warn`, `error`, `off`. The default value is `warn`.                                            |
| --metafile                              | string   | Path for the bundle metadata file. `fileDependencies` lists the bundled files, relative to the current directory. The command only writes a metadata file when it bundles a single API.                                                                   |
| --overlay                               | [string] | Apply an [Overlay](#apply-overlays) to the bundle. Repeat the option to apply several overlays in order. Replaces the `overlays` set for the API in the configuration file.                                                                               |
| --output, -o                            | string   | Name or folder for the bundle file specified using the command line. If you don't specify the file extension, `.yaml` is used by default. If the specified folder doesn't exist, it's created automatically. **Overwrites existing bundler output file.** |
| --remove-unused-components              | boolean  | Remove unused components from the `bundle` output.                                                                                                                                                                                                        |
| --skip-decorator                        | [string] | Ignore certain decorators. See the [Skip preprocessor, rule, or decorator section](#skip-preprocessor-rule-or-decorator).                                                                                                                                 |
| --skip-preprocessor                     | [string] | Ignore certain preprocessors. See the [Skip preprocessor, rule, or decorator section](#skip-preprocessor-rule-or-decorator).                                                                                                                              |
| --component-names-strategy              | string   | How to name inlined Schema components. <br/> **Possible values:** `basename` (default) or `title`. See [Configure the component names strategy](#configure-the-component-names-strategy).                                                                 |

## Examples

### Bundle a single API description

This command creates a bundled file at the path `dist/openapi.json` starting from the root API description file `openapi/openapi.yaml` and following the `$ref` to other files if appropriate. The bundled file is in JSON format.

```bash
redocly bundle openapi/openapi.yaml --output dist/openapi.json
```

### Bundle multiple API descriptions

This command creates one bundled file for each of the specified apis in the `dist/` folder. Bundled files are in JSON format.

```bash Command
redocly bundle --output dist --ext json openapi/openapi.yaml openapi/museum.yaml
```

The `dist/` folder contents after the `bundle` command is executed:

<pre>
dist/openapi.json
dist/museum.json
</pre>

Alternatively, you can specify the default `output` location for a bundled API in the `apis` section of your Redocly configuration file.
This is especially useful when bundling multiple APIs.

```yaml
apis:
  orders@v1:
    root: orders/openapi.yaml
    output: dist/orders.json
  accounts@v1:
    root: accounts/openapi.yaml
    output: dist/accounts.json
```

Given the `redocly.yaml` configuration file above, the following command bundles the APIs `foo` and `bar` into the `dist/` folder.

```bash
redocly bundle
```

Please note, that providing an API to the `bundle` command results in the command bundling only the specified API.
Additionally, the `--output` option is only meaningful when used with APIs specified in the command line.
For such an API, `--output` takes precedence over the `output` of the configuration file.
When an API writes its bundle to a path that another API already wrote, the command warns that this bundle replaces the earlier one.

### Create a fully dereferenced bundle

A fully dereferenced bundle does not use `$ref` at all, all the references are resolved and placed into the API description file. This can be useful if you need to prepare an OpenAPI file to be used by another tool that does not understand the `$ref` syntax.

```bash
redocly bundle --dereferenced --output dist --ext json openapi/openapi.yaml openapi/museum.yaml
```

The schemas of a dereferenced bundle have no `$id`, `$anchor`, or `$dynamicAnchor`.
A dereferenced bundle copies a schema to each place that references it, and JSON Schema allows each of these identifiers only once.
The bundle also omits a `$schema` next to an `$id`, because JSON Schema allows `$schema` in a nested schema only together with an `$id`.

The bundle keeps these keywords in all schemas if any of the following is true:

- A schema uses `$dynamicRef`.
- A `$ref` to a schema stays in the bundle, for example with `--keep-url-references`.
- A schema has a `$schema` with a JSON Schema dialect other than the default dialect of the API description.

{% admonition type="warning" name="Note" %}
JSON output only works when there are no circular references.
{% /admonition %}

### Apply overlays

An [Overlay](https://spec.openapis.org/overlay/latest.html) describes changes to an API description in a separate file, for example to hide internal operations or add details for a public version of an API.
The `bundle` command applies Overlay 1.0, 1.1, and 1.2 documents to the bundled API description.

```bash
redocly bundle openapi.yaml --overlay=overlays/public.yaml --overlay=overlays/branding.yaml -o dist/public.yaml
```

To apply overlays every time an API is bundled, list them under `overlays` in the `apis` section of your Redocly configuration file.
Paths are relative to the configuration file.

```yaml
apis:
  public:
    root: openapi.yaml
    output: dist/public.yaml
    overlays:
      - overlays/public.yaml
      - overlays/branding.yaml
```

The `--overlay` option replaces the overlays listed in the configuration file.

Overlays are applied to the bundled API description before decorators run and before unused components are removed.
Write each action's `target` against the output of `redocly bundle` without overlays: it reaches everything the bundle includes, even parts that live in separate files.
Decorators see the changes the overlays make.
For example, an overlay can mark operations with `x-internal: true`, and the [`remove-x-internal`](../decorators/remove-x-internal.md) decorator then removes them.
When you create a dereferenced bundle, the overlays are applied before the references are resolved, so a change to a component reaches every place that uses it.

A `$ref` in an overlay value that points to a file is relative to the overlay file, or to the overlay's `$self` URI in Overlay 1.2.
The command bundles the referenced files like the rest of the API description.
A `$ref` that starts with `#`, such as `$ref: '#/components/schemas/Ticket'`, points into the API description.

If an action can't be applied, for example because its `target` isn't a valid JSONPath expression, the command reports an error and doesn't create the bundle unless you use `--force`.
An action whose `target` matches nothing changes nothing and isn't reported.

See [Apply overlays](../guides/apply-overlays.md) for a step-by-step guide.

### Use alternative configuration file

By default, the CLI tool looks for the Redocly configuration file in the current working directory. Use the optional `--config` argument to provide an alternative path to a configuration file.

```bash
redocly bundle --config=./another/directory/config.yaml
```

### Skip preprocessor, rule, or decorator

You may want to skip specific preprocessors, rules, or decorators upon running the command.
{% tabs %}
{% tab label="Skip preprocessors" %}

```bash
redocly bundle --skip-preprocessor=discriminator-mapping-to-one-of --skip-preprocessor=another-example
```

{% /tab  %}
{% tab label="Skip decorators" %}

```bash
redocly bundle --skip-decorator=generate-code-samples --skip-decorator=remove-internal-operations
```

{% /tab  %}
{% /tabs  %}
{% admonition type="success" name="Tip" %}
To learn more about preprocessors, rules, and decorators, refer to the [custom plugins](../custom-plugins/index.md) page.
{% /admonition %}

### Configure component renaming conflicts

When bundling API descriptions that contain external references, you may encounter situations where different schemas use the same name but have different contents.
By default, Redocly CLI warns you about these naming conflicts and automatically renames the duplicates (for example, renaming `Schema` to `Schema-2`).

You can adjust how the CLI handles these naming conflicts with the `--component-renaming-conflicts-severity` option:

- `off`: No warnings or errors are shown.
- `warn` (default): Shows a warning and renames conflicting components automatically.
- `error`: Treats conflicts as errors; the bundling process fails if a naming conflict is detected.

For example, to fail the bundle instead of silently renaming conflicting components:

```bash
redocly bundle openapi.yaml -o bundled.yaml --component-renaming-conflicts-severity=error
```

### Configure the component names strategy

When the bundler inlines an externally-referenced Schema, it must give the component a name.
The `--component-names-strategy` option controls how that name is derived.

Consider two files that share the `Order.yaml` basename:

```yaml
# schemas/models/Order.yaml
type: object
title: Order model

# schemas/requests/Order.yaml
type: object
title: Order request
```

{% tabs %}
{% tab label="basename (default)" %}

Names come from the `$ref` — the JSON Pointer fragment, or the file's basename when there's no fragment.
Because both files are `Order.yaml`, they collide and the duplicate is auto-numbered:

```bash
redocly bundle openapi.yaml -o bundled.yaml --component-names-strategy=basename
```

The output uses `Order` and `Order-2`.
The auto-numbered suffix is brittle: an unrelated `$ref` change can renumber it.

{% /tab  %}
{% tab label="title" %}

Names come from each schema's `title`, converted to PascalCase (words are split on spaces, capitalized, and joined), so they don't depend on file paths or `$ref` order:

```bash
redocly bundle openapi.yaml -o bundled.yaml --component-names-strategy=title
```

The output uses `OrderModel` and `OrderRequest`.

{% /tab  %}
{% /tabs  %}

{% admonition type="warning" name="Title sanitization" %}
The OpenAPI and AsyncAPI specifications allow only ASCII letters (`a`–`z`, `A`–`Z`), digits, `.`, `-`, and `_` in a Components Object key.
All other characters, including non-ASCII letters such as `é` or `я`, are replaced with `-` (for example, `User & Group` becomes `User-Group`).
Schemas without `title` can't be named using the `--component-names-strategy=title` strategy.
The bundling process reports an error for such schemas.
{% /admonition %}

To catch name collisions before bundling, set the matching `strategy` option on the [`component-name-unique`](../rules/oas/component-name-unique.md) rule.

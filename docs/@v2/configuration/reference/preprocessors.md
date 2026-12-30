# `preprocessors`

## Introduction

The `preprocessors` configuration section defines transformation steps that run before linting when you run `lint`, `bundle`, or `build-docs`.
Preprocessors are similar to [decorators](./decorators.md) and follow the same configuration structure, except they run before the validation and linting step rather than after.

Running before the validation and linting step makes preprocessors brittle because the document may not be valid, and the extra processing step can affect performance.
Redocly CLI includes no built-in preprocessors, so we recommend using decorators where possible.

When your use case requires preprocessing, define preprocessors in a [custom plugin](../../custom-plugins/custom-decorators.md) and enable them in `redocly.yaml`.
You can use the `preprocessors` block at the root of `redocly.yaml` or inside an [API-specific section](./apis.md).

## Options

{% table %}

- Option
- Type
- Description

---

- {preprocessor name}
- string | [Preprocessor object](#preprocessor-object)
- **REQUIRED.**
  Add each preprocessor by its prefixed name (`<plugin-id>/<preprocessor-id>`).
  Set the value to `on` or `off` to enable or disable a preprocessor, or use a [Preprocessor object](#preprocessor-object) to pass configuration options.

{% /table %}

### Preprocessor object

{% table %}

- Option
- Type
- Description

---

- {additional properties}
- any
- Custom configuration options defined by the preprocessor in your plugin.

---

- severity
- string
- Severity level of any problems reported with this preprocessor.
  The value must be one of `error`, `warn`, or `off`, where `off` disables the preprocessor.

{% /table %}

## Examples

Preprocessors come from [custom plugins](../../custom-plugins/index.md), so include the plugin in `plugins` before referencing its preprocessors in `preprocessors`.
Each key under `preprocessors` uses the plugin's `id` as a prefix.

### Configure preprocessors from custom plugins

The following example registers a plugin and enables a preprocessor named `normalize-info` from a plugin with the `id` `my-plugin`:

```yaml
plugins:
  - './plugins/my-plugin.js'

preprocessors:
  my-plugin/normalize-info: on
```

To pass options to a preprocessor, use an object instead of `on`:

```yaml
plugins:
  - './plugins/my-plugin.js'

preprocessors:
  my-plugin/normalize-info:
    prefix: 'API: '
```

## Related options

- [apis](./apis.md) configuration options allow setting per-API configuration in `redocly.yaml`.
- [decorators](./decorators.md) offer transformations that run after linting.
- [plugins](./plugins.md) allow code extensions to extend the existing functionality.

## Resources

- [Custom plugins](../../custom-plugins/index.md) offer a way to extend the functionality of Redocly.
- [Decorators in plugins](../../custom-plugins/custom-decorators.md) shows the plugin structure for preprocessors and decorators.

---
seo:
  title: build-docs command in Redocly CLI v2
  description: Build standalone Redoc CE 3 HTML documentation from OpenAPI, AsyncAPI, GraphQL, or gRPC descriptions with the Redocly CLI v2 build-docs command and custom templates.
---

# `build-docs`

## Introduction

The `build-docs` command builds [Redoc CE](https://redocly.com/docs/redoc/) into an HTML file that contains your API documentation.
The standalone HTML file can be easily shared or hosted on a platform of your choice.

The command supports Swagger 2.0, OpenAPI 3.0/3.1/3.2, AsyncAPI 2.x/3.x, GraphQL schemas (`.graphql` or `.gql` files), and gRPC descriptions (`.proto` files).

The page uses Redoc CE 3 and loads the Redoc scripts from the Redocly CDN.
Pass `--inlineBundle` to embed them, so the page works without loading the Redoc scripts from the CDN.
Only the Redocly logo in the sidebar loads from the CDN.

The page sends [Redoc telemetry](https://redocly.com/docs/redoc/telemetry) from readers' browsers.
To turn it off, build the page with `REDOCLY_TELEMETRY=off` or with `telemetry: off` in the configuration file.

Redoc options come from the configuration file key that matches the type of your API description: `openapi`, `asyncapi`, `graphql`, or `grpc`.
The command also applies the [decorators](../decorators.md) and [preprocessors](../configuration/reference/preprocessors.md) from the configuration file.

{% admonition type="warning" name="Upgrading from Redoc 2" %}
Redoc 3 renamed or removed some Redoc 2 configuration options and replaced the Redoc 2 theme object with CSS custom properties.
When you upgrade, review your Redoc settings against the [Redoc configuration options](https://redocly.com/docs/realm/config/openapi) and check your custom templates.
Read [what's new in Redoc 3](https://redocly.com/blog/redoc-3-whats-new) for details.
To keep the Redoc 2 output, use Redocly CLI v1: `npx @redocly/cli@v1-archive build-docs <api>`.
{% /admonition %}

## Usage

```bash
redocly build-docs <api>
redocly build-docs <api> --output=custom.html
redocly build-docs <api> --inlineBundle
redocly build-docs <api> --openapi.hideDownloadButtons
redocly build-docs <api> --template custom.hbs
redocly build-docs <api> -t custom.hbs --templateOptions.metaDescription "Page meta description"
```

## Options

| Option            | Type    | Description                                                                                                                                                         |
| ----------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| api               | string  | **REQUIRED.** Path to the API description filename or alias that you want to generate the build for. Refer to [the API section](#specify-api) for more details.     |
| --asyncapi        | string  | Customize your output with [Redoc AsyncAPI options](https://redocly.com/docs/realm/config/asyncapi). Use dot notation, for example `--asyncapi.jsonSamplesDepth 4`. |
| --config          | string  | Path to the [configuration file](#use-an-alternative-configuration-file). Defaults to `redocly.yaml` in the local folder.                                           |
| --graphql         | string  | Customize your output with [Redoc GraphQL options](https://redocly.com/docs/realm/config/graphql). Use dot notation, for example `--graphql.showBuiltInScalars`.    |
| --grpc            | string  | Customize your output with [Redoc gRPC options](https://redocly.com/docs/realm/config/grpc). Use dot notation, for example `--grpc.importPaths protos`.             |
| --help            | boolean | Show help.                                                                                                                                                          |
| --inlineBundle    | boolean | Embed the Redoc scripts into the output file instead of loading them from the Redocly CDN. The default value is `false`.                                            |
| --lint-config     | string  | Specify the severity level for the configuration file. Possible values: `warn`, `error`, `off`. Default value is `warn`.                                            |
| --openapi         | string  | Customize your output with [Redoc OpenAPI options](https://redocly.com/docs/realm/config/openapi). Use dot notation, for example `--openapi.hideDownloadButtons`.   |
| --output, -o      | string  | Set the path and name of the output file. The default value is `redoc-static.html`.                                                                                 |
| --template, -t    | string  | Use custom [Handlebars](https://handlebarsjs.com/) templates to render your API description.                                                                        |
| --templateOptions | string  | Add template options you want to pass to your custom Handlebars template. To add options, use dot notation.                                                         |
| --title           | string  | Set the page title.                                                                                                                                                 |

## Examples

### Specify API

The `build-docs` command behaves differently depending on how you pass the API to it, and whether the [configuration file](#use-an-alternative-configuration-file) exists.

#### Pass an API directly

```bash
redocly build-docs openapi.yaml
```

In this case, the `build-docs` command builds the API description that was passed to the command.
Even if a configuration file exists, the command does not check for APIs listed in it.

#### Pass an API alias

Instead of a full path, you can use an API name from the `apis` object of your Redocly configuration file.
For example, with a `redocly.yaml` configuration file containing the following entry for `cafe`:

```yaml Configuration file
apis:
  cafe:
    root: ./openapi/cafe.yaml
```

You can generate a build by including the API name with the command, as shown in the following example:

```bash Command
redocly build-docs cafe
```

In this case, after resolving the path behind the `cafe` name, `build-docs` generates a build of the `cafe.yaml` file.
For this approach, the Redocly configuration file is mandatory.
Any additional configurations provided in the file are also used by the command.

### Use an alternative configuration file

By default, the CLI tool looks for the [Redocly configuration file](../configuration/index.md) in the current working directory.
Use the optional `--config` argument to provide an alternative path to a configuration file.

```bash
redocly build-docs cafe --config=./another/directory/config.yaml
```

### Configure Redoc

Each API description type reads its options from its own configuration file key, so one file can configure all four:

```yaml Configuration file
openapi:
  hideDownloadButtons: true
asyncapi:
  jsonSamplesDepth: 4
graphql:
  showBuiltInScalars: true
grpc:
  importPaths:
    - protos
```

See [Configure Redoc CE](https://redocly.com/docs/redoc/config) for the options that Redoc CE supports.

The matching command-line argument replaces the options from the configuration file:

```bash
redocly build-docs openapi.yaml --openapi.hideDownloadButtons
```

### Resolve gRPC imports

The command reads each `.proto` file that the entry file imports.
It looks for an import in the folders listed in `grpc.importPaths`, next to the importing file, and then in the parent folders of the importing file.
The paths in `grpc.importPaths` are relative to the configuration file.
The paths in the `--grpc` option are relative to the current folder.
For a remote entry file, both are relative to the URL of its folder, and each import is requested with the query of the entry URL.

```yaml Configuration file
grpc:
  importPaths:
    - third_party
```

The command stops with an error that lists each import it can't find.

### Use a custom template

The following command builds docs using a custom Handlebars template and adds metadata to the meta tag in the head of the page using `templateOptions`:

```bash
redocly build-docs ./openapi/api.yaml -t custom.hbs --templateOptions.metaDescription "Page meta description"
```

Sample custom Handlebars template:

```handlebars
<html lang='en'>
  <head>
    <meta charset='utf8' />
    <title>{{title}}</title>
    <!-- needed for adaptive design -->
    <meta description='{{{templateOptions.metaDescription}}}' />
    <meta name='viewport' content='width=device-width, initial-scale=1' />
    <style>
      body {
        padding: 0;
        margin: 0;
      }
    </style>
    {{{redocHead}}}
  </head>
  <body>
    {{{redocHTML}}}
  </body>
</html>
```

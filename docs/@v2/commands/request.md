# `request`

The `request` command sends a request to one operation of an OpenAPI description and prints the response.
It reads the URL and the parameters from the description, so you only need the `operationId`, the values, and the credentials if the API requires them.
It doesn't generate any files.

{% admonition type="warning" name="Experimental" %}
This is an experimental feature.
Its behavior, command, flags, and output may change in future releases.
{% /admonition %}

## Usage

```bash
redocly request <api> --list
redocly request <api> <operation> --describe
redocly request <api> <operation> [path parameters] [--parameter value] [options]
```

Path parameters are positional and follow the order of the path.
Query, header, and cookie parameters are options in kebab case: `X-Tenant` becomes `--x-tenant`.

## Options

| Option        | Type     | Description                                                                                             |
| ------------- | -------- | ------------------------------------------------------------------------------------------------------- |
| api           | string   | **REQUIRED.** Path or URL of the API description, or an alias from the configuration file.              |
| operation     | string   | `operationId` of the operation. Without it, the command lists the operations.                           |
| --list        | boolean  | List the operations, one JSON object per line.                                                          |
| --describe    | boolean  | Print the usage of the operation, and the description with only the components that the operation uses. |
| --header, -H  | [string] | Header of the request, in `"Name: value"` format. Repeat the option for multiple headers.               |
| --allow-write | boolean  | Send a request with a method other than `GET`, `HEAD`, or `OPTIONS`.                                    |
| --dry-run     | boolean  | Print the request without sending it. The values of `--header` are hidden.                              |
| --json        | string   | JSON request body: the text, `@file`, or `@-` for the standard input.                                   |
| --server-url  | string   | Replace the server URL of the description.                                                              |
| --config      | string   | Specify path to the [configuration file](../configuration/index.md).                                    |
| --help        | boolean  | Display help.                                                                                           |

## Authentication

Pass the credentials in a header, as in `curl`:

```bash
redocly request openapi.yaml listOrders -H "Authorization: Bearer $API_TOKEN"
```

An environment variable keeps the token out of the shell history.
The command sends the header to the server that the description names, so check the URL with `--dry-run` first when you don't trust the description.

## Output

The response body goes to the standard output.
When a request fails, the command prints one JSON object to the standard error and exits with code `1`.
The `error.code` field tells the reason: `1` for an API error, `2` for an authentication error, and `4` for incorrect arguments.

The command doesn't check the request body or the response against their schemas.
Use [`respect`](./respect.md) to test an API.

## Examples

```bash
redocly request openapi.yaml listMenuItems --limit 1
```

```bash
redocly request openapi.yaml createOrder --json @order.json --allow-write
```

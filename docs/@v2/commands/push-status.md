# `push-status`

This command is used with the Redocly platform only.
It provides details about files, deployments, API scorecards, and link checker results, using a `<pushId>` that is returned by an earlier `push` command.
When a deployment fails, the command lists the failed checks.

The `push-status` command can be used whenever the application or process executing a `push` command (without `--wait-for-deployment` option) returns the `pushId`.
This identifier can be used by subsequent systems to perform custom logic when the deployment is completed.

## Prerequisites

Have the following before you use the `push-status` command:

- A user account in a [Redocly platform project](https://auth.cloud.redocly.com/).
- An active organization [API key](https://redocly.com/docs/platform/organization/api-keys), or a session from the [`login`](./login.md) command.
- [Redocly CLI](../installation.md) v1.10.x or later.

## Authentication

Use the `REDOCLY_AUTHORIZATION` environment variable to set the API key.
See the [Manage API keys](https://redocly.com/docs/platform/organization/api-keys) page in the documentation for details on how to get your API key in the Redocly platform.
Without an API key, the command uses the session of the [`login`](./login.md) command.
In a GitHub Actions workflow, the command can also authenticate without an API key, as the `push` command does.
See [Authenticate from GitHub Actions without an API key](./push.md#authenticate-from-github-actions-without-an-api-key).

## Usage

```bash
REDOCLY_AUTHORIZATION=<api-key> redocly push-status <pushId> --organization <organizationId> --project <projectId> [--wait] [--continue-on-deploy-failures] [--max-execution-time <timeInSeconds>]
```

## Options

| Option                        | Type    | Description                                                                                                                    |
| ----------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------ |
| pushId                        | string  | **REQUIRED.** Identifier of the push you are tracking. Returned as result of the [`push`](./push.md) command.                  |
| --organization, -o            | string  | **REQUIRED.** [Organization ID](#find-ids), for example `org_01h1s5z6vf2mm1mz3hevnn9va7`.                                      |
| --project, -p                 | string  | **REQUIRED.** [Project ID](#find-ids), for example `prj_01hh1t9sa6gwfv5naz04gr7ehm`.                                           |
| --domain, -d                  | string  | The domain that the `push` command pushed to. Default value is [https://app.cloud.redocly.com](https://app.cloud.redocly.com). |
| --lint-config                 | string  | Severity level for configuration file linting. <br/> **Possible values:** `warn`, `error`, `off`. Default value is `warn`.     |
| --wait                        | boolean | Waits until the build is completed if it is in progress. Default value is `false`.                                             |
| --max-execution-time          | number  | Maximum wait time for build completion in seconds (used in conjunction with the `--wait` option). Default value is `1200`.     |
| Option                        | Type    | Description                                                                                                                    |
| ----------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------ |
| pushId                        | string  | **REQUIRED.** Identifier of the push you are tracking. Returned as result of the [`push`](./push.md) command.                  |
| --organization, -o            | string  | **REQUIRED.** [Organization ID](#find-ids), for example `org_01h1s5z6vf2mm1mz3hevnn9va7`.                                      |
| --project, -p                 | string  | **REQUIRED.** [Project ID](#find-ids), for example `prj_01hh1t9sa6gwfv5naz04gr7ehm`.                                           |
| --domain, -d                  | string  | The domain that the `push` command pushed to. Default value is [https://app.cloud.redocly.com](https://app.cloud.redocly.com). |
| --lint-config                 | string  | Severity level for configuration file linting. <br/> **Possible values:** `warn`, `error`, `off`. Default: `warn`.             |
| --wait                        | boolean | Waits until the build is completed if it is in progress. Default: `false`.                                                     |
| --max-execution-time          | number  | Maximum wait time for build completion in seconds (used in conjunction with the `--wait` option). Default: `1200`.             |
| --continue-on-deploy-failures | boolean | Prevents the command from returning a non-zero exit code when the deployment fails. Default: `false`.                          |

<details>
<summary>How to find the organization and project IDs<a id="find-ids"></a></summary>

1. Log in to Redocly.
2. Open **Organization settings** and copy the **Organization ID**.
3. Open the project and copy the **Project ID** from **Project settings**.

Organization and project slugs are still accepted and resolved to IDs, but they are deprecated.

</details>

## Examples

When `push` is performed from the repository's default branch, a preview build is automatically followed by a production build; this command can send only the completed builds or wait for uncompleted builds to complete.

### Get the build status of a specific push

The following example command prints the status of completed preview and production builds as well as scorecards if they exist for the push with the ID `push_01hkw0p0wg348n3gtxmv8rt6hy` in the `redocly` organization and `awesome-api-docs` project:

```bash
REDOCLY_AUTHORIZATION='api-key' redocly push-status push_01hkw0p0wg348n3gtxmv8rt6hy -o=org_01h1s5z6vf2mm1mz3hevnn9va7 -p=prj_01hh1t9sa6gwfv5naz04gr7ehm
```

If there are preview or production builds that haven't completed yet for the push ID, they are not included in the output of this command.

### Get build status for a specific push and wait until it is completed

You can configure the `push-status` command to check the deployment statuses of the preview build (and subsequent production build if applicable), and if the builds are not complete, check every 5 seconds until the builds are complete.

The following example command prints the status for the preview and production builds as well as scorecards if they exist for the push with the ID `push_01hkw0p0wg348n3gtxmv8rt6hy` in the `redocly` organization and `awesome-api-docs` project:

```bash
REDOCLY_AUTHORIZATION='api-key' redocly push-status push_01hkw0p0wg348n3gtxmv8rt6hy -o=org_01h1s5z6vf2mm1mz3hevnn9va7 -p=prj_01hh1t9sa6gwfv5naz04gr7ehm --wait
```

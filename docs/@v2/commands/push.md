---
seo:
  title: push command in Redocly CLI v2
  description: Push files to a Redocly platform project with the Redocly CLI v2 push command, overwrite mount paths, or wait for deployments.
---

# `push`

Use the push command with the Redocly platform.

This command is used to push files from another location to a Redocly platform project.
The `push` command uses the [remote content](https://redocly.com/docs/platform/project/remote-content/remote-content) feature, which is available on the Scale and Enterprise [plans](https://redocly.com/pricing/).

{% admonition type="warning" name="The content is overwritten" %}
The content of the destination folder (in other words the `--mount-path`) is overwritten every time changes are detected in comparison to the current content.
{% /admonition %}

## Before you begin

Have the following values ready to use with the `push` command:

- A user account in a [Redocly platform project](https://auth.cloud.redocly.com/).
- An active organization [API key](https://redocly.com/docs/platform/organization/api-keys), or a session from the [`login`](./login.md) command.
- [Redocly CLI](../installation.md) installed.

Use the `REDOCLY_AUTHORIZATION` environment variable to set the API key.
See the [Manage API keys](https://redocly.com/docs/platform/organization/api-keys) page in the documentation for details on how to get your API key in the Redocly platform.
Without an API key, the command uses the session of the [`login`](./login.md) command.

## Authenticate from CI without an API key

A GitHub Actions workflow or a GitLab CI/CD job can run the `push` command without a stored API key.
The command exchanges the OIDC token of the job for a short-lived credential that works for one project.

1. In the project, navigate to **Remote content** > **CI/CD access** tab and trust the repository.
   This feature is available on the Enterprise plan and in the Scale plan add-on.
2. Give the job an OIDC token.
   In GitHub Actions, grant the job the `id-token: write` permission.
   In GitLab CI/CD, declare the token in `id_tokens` with the variable name `REDOCLY_ID_TOKEN`.
   Set `aud` to the origin of the Redocly platform, for example `https://app.cloud.redocly.com`.
3. Run the command without setting `REDOCLY_AUTHORIZATION`.

The command uses the first of these that it finds:

1. The API key in `REDOCLY_AUTHORIZATION`.
2. The OIDC token in `REDOCLY_ID_TOKEN`.
3. The OIDC token that a GitHub Actions job requests.
4. The session of the [`login`](./login.md) command.

{% tabs %}
{% tab label="GitHub Actions" %}

```yaml
permissions:
  id-token: write
  contents: read

steps:
  - uses: actions/checkout@v4
  - run: npx @redocly/cli push docs/museum.yaml --organization <organizationId> --project <projectId> --mount-path docs/museum --branch "$GITHUB_REF_NAME" --author "$GITHUB_ACTOR <$GITHUB_ACTOR@users.noreply.github.com>" --message "Update the docs"
```

{% /tab %}
{% tab label="GitLab CI/CD" %}

```yaml
push-to-redocly:
  image:
    name: redocly/cli
    entrypoint: ['']
  stage: deploy
  id_tokens:
    REDOCLY_ID_TOKEN:
      aud: https://app.cloud.redocly.com
  rules:
    - if: $CI_COMMIT_BRANCH == 'main'
  script:
    - |-
      redocly push docs \
        --organization <organizationId> \
        --project <projectId> \
        --mount-path docs/museum \
        --default-branch "$CI_DEFAULT_BRANCH" \
        --branch "$CI_COMMIT_BRANCH" \
        --author "$CI_COMMIT_AUTHOR" \
        --commit-sha "$CI_COMMIT_SHA" \
        --commit-url "$CI_PROJECT_URL/-/commit/$CI_COMMIT_SHA" \
        --repository "$CI_PROJECT_ID" \
        --created-at "$CI_COMMIT_TIMESTAMP" \
        --message "$CI_COMMIT_TITLE" \
        --wait-for-deployment
```

{% /tab %}
{% /tabs %}

The credential lasts 60 minutes.
The wait of `--wait-for-deployment` uses the same credential as the upload, so the push and the wait must finish within 60 minutes.

A GitLab CI/CD job gets its token once, when the job starts, and the Redocly platform accepts each token for one exchange.
A token from `REDOCLY_ID_TOKEN` therefore works for one command.
Use `push --wait-for-deployment` to upload and wait in one command.
To run `push-status` in the same pipeline, run it in another job, which gets its own token.

## Command usage

```bash
REDOCLY_AUTHORIZATION=<api-key> redocly push <files> --organization <organizationId> --project <projectId> --mount-path <mountPath> --branch <branch> --message <message> --author <'Author Name <author-email@example.com>'> [--commit-sha <sha>] [--commit-url <url>] [--created-at <commitCreationDate>] [--repository <repositoryId> ] [--namespace <repositoryOrg>] [--default-branch <repositoryDefaultBranch>] [--domain <domain>] [--wait-for-deployment] [--continue-on-deploy-failures] [--replace] [--max-execution-time <timeInSeconds>] [--lint-config <warn | error | off>] [--verbose]

```

## Command options

| Option                        |   Type   | Description                                                                                                                                                                            |
| ----------------------------- | :------: | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| files                         | [string] | **REQUIRED.** List of folders and/or files to upload.                                                                                                                                  |
| --organization, -o            |  string  | **REQUIRED.** [Organization ID](#find-ids), for example `org_01h1s5z6vf2mm1mz3hevnn9va7`.                                                                                              |
| --project, -p                 |  string  | **REQUIRED.** [Project ID](#find-ids), for example `prj_01hh1t9sa6gwfv5naz04gr7ehm`.                                                                                                   |
| --mount-path, -mp             |  string  | **REQUIRED.** The path where the files are mounted in the project. Cannot be empty or identical to the project path.                                                                   |
| --branch, -b                  |  string  | **REQUIRED.** The branch files are pushed from.                                                                                                                                        |
| --author, -a                  |  string  | **REQUIRED.** The author of the push in the format: `'Author Name <author-email@example.com>'`.                                                                                        |
| --message, -m                 |  string  | **REQUIRED.** The commit message for the push.                                                                                                                                         |
| --commit-sha, -sha            |  string  | Commit SHA.                                                                                                                                                                            |
| --commit-url, -url            |  string  | Commit URL.                                                                                                                                                                            |
| --repository                  |  string  | Repository ID. Example: `redocly-cli`.                                                                                                                                                 |
| --namespace                   |  string  | Repository owner/organization/workspace. Example: `Redocly`.                                                                                                                           |
| --created-at                  |  string  | Commit creation date. Format: `yyyy-mm-ddThh:mm:ss+offset value`. Example: `2024-02-20T14:26:26+02:00`                                                                                 |
| --domain                      |  string  | The domain to which the files are pushed. Default value is [https://app.cloud.redocly.com](https://app.cloud.redocly.com).                                                             |
| --default-branch              |  string  | The default branch of the repository the push originates from. Default value is `main`.                                                                                                |
| --lint-config                 |  string  | Severity level for configuration file linting. <br/> **Possible values:** `warn`, `error`, `off`. Default value is `warn`.                                                             |
| --max-execution-time          |  number  | Maximum wait time for deployment completion in seconds (used in conjunction with the `--wait-for-deployment` option). Default value is `1200`.                                         |
| --wait-for-deployment         | boolean  | Waits until the build is completed if it is in progress. Behaves the same as `push-status` command when passed. See [push-status](./push-status.md) command. Default value is `false`. |
| --continue-on-deploy-failures | boolean  | Prevents the command from returning a non-zero exit code when the deployment fails. Default value is `false`.                                                                          |
| --replace                     | boolean  | Removes the files under the `--mount-path` that are not part of this push. Default value is `false`.                                                                                   |
| --verbose                     | boolean  | Verbose output. Default value is `false`.                                                                                                                                              |
| --help                        | boolean  | Help output for the command.                                                                                                                                                           |

<details>
<summary>How to find the organization and project IDs<a id="find-ids"></a></summary>

1. Log in to Redocly.
2. Open **Organization settings** and copy the **Organization ID**.
3. Open the project and copy the **Project ID** from **Project settings**.

Organization and project slugs are still accepted and resolved to IDs before the push, but they are deprecated.

</details>

## Example usage

### Push files to the `push-docs` project in the default organization

The following command pushes the `index.md` and `docs/push.yaml` files to the `push-docs` project in the `redocly` organization, both given by their IDs:

```bash
REDOCLY_AUTHORIZATION=<api-key> \
redocly push index.md docs/push.yaml \
          --organization org_01h1s5z6vf2mm1mz3hevnn9va7 \
          --project prj_01hh1t9sa6gwfv5naz04gr7ehm \
          --mount-path 'docs/push' \
          --branch "docs/push-info" \
          --author "User <user@example.com>" \
          --message "Add new docs"
```

Pushed files are added to an auto-generated preview branch with a `-docs/push-info` suffix.
The committer is `User <user@example.com>`, and the commit message is `Add new docs`.
The files are added inside the `docs/push` folder in the project (the folder is created if it doesn't exist yet, if the folder does exist then the contents are overwritten).

### Push file to the `push-docs` project in the `default` organization and wait until it is deployed

This command example does the same as the [previous example](#push-files-to-the-push-docs-project-in-the-default-organization), but waits until the preview deployment finishes due to passed `--wait-for-deployment` option:

```bash
REDOCLY_AUTHORIZATION=<api-key> \
redocly push docs/push.yaml \
          --organization org_01h1s5z6vf2mm1mz3hevnn9va7 \
          --project prj_01hh1t9sa6gwfv5naz04gr7ehm \
          --mount-path 'docs/push' \
          --branch "docs/push-info" \
          --author "User <user@example.com>" \
          --message "Add new docs" \
          --wait-for-deployment
```

The command returns when the deployment is completed.

### Push files and remove the ones deleted from the source

The following command pushes the contents of the `docs` folder.
It also removes the files under the `docs/push` mount path that are not part of this push, for example, files deleted from the source repository since the previous push:

```bash
REDOCLY_AUTHORIZATION=<api-key> \
redocly push docs \
          --organization org_01h1s5z6vf2mm1mz3hevnn9va7 \
          --project prj_01hh1t9sa6gwfv5naz04gr7ehm \
          --mount-path 'docs/push' \
          --branch "docs/push-info" \
          --author "User <user@example.com>" \
          --message "Sync docs" \
          --replace
```

Without `--replace`, the pushed files are added to the mount path and the files that already exist there are kept.

{% admonition type="warning" name="Push each mount path from one source" %}
With `--replace`, each push removes the files that earlier pushes added to the same mount path.
If several pipelines or commands push to one mount path, push all of their files in a single `push` command.
{% /admonition %}

### Push files from a GitHub action to the `push-docs` project in the `Docs` organization and wait until it is deployed

The following command pushes the `docs/museum.yaml` file to the project `push-docs` in the `Docs` organization.
It uses the variables available in the GitHub actions context to supply information to the destination.

```bash
npx @redocly/cli push docs/museum.yaml \
              --organization "Docs" \
              --project "push-docs" \
              --mount-path "/docs/remotes/cicd" \
              --default-branch "${{ github.event.repository.default_branch || github.event.repository.master_branch }}" \
              --branch "${{ github.ref_name }}" \
              --author "${{ github.event.head_commit.author.name }} <${{ github.event.head_commit.author.email }}>" \
              --commit-sha "${{ github.event.head_commit.id }}" \
              --commit-url "${{ github.event.head_commit.url }}" \
              --namespace "${{ github.event.repository.owner.login }}" \
              --repository "${{ github.event.repository.name }}" \
              --created-at "${{ github.event.head_commit.timestamp }}" \
              --message "${{ github.event.head_commit.message }}" \
              --wait-for-deployment
```

The `docs/museum.yaml` file from the repository the action is running on is added to the `/docs/remotes/cicd` folder.
The change is made on behalf of the latest commit author and uses the most recent commit message.

The `--commit-sha`, `--commit-url`, `--namespace`, `--repository` options are used to attach the details of the push to the deployment and are also shown on the Redocly platform "Deployments" page.
This information is useful in case you have multiple sources for the pushes.

Whenever a `push` is performed from the default branch (`--branch "${{ github.ref_name }}"` and equals to `--default-branch "${{ github.event.repository.default_branch || github.event.repository.master_branch }}"`) - a production deployment starts automatically after a successful preview deployment.
In this case the command waits for both deployments to finish.

## Resources

- Use the [push-status command](./push-status.md) to check on an in-progress deploy.
- For use in a CI context, check out the [GitHub Action](https://redocly.com/docs/platform/project/remote-content/reunite-push-action).

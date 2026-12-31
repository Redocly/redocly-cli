# @redocly/platform-integration

## 2.100.0

### Patch Changes

- Updated @redocly/config to v0.97.0.
- Updated @redocly/openapi-core to v2.100.0.

## 2.99.0

### Patch Changes

- Updated @redocly/config to v0.94.0.
- Updated @redocly/openapi-core to v2.99.0.

## 2.98.0

### Patch Changes

- Updated @redocly/config to v0.92.0.
- Updated @redocly/openapi-core to v2.98.0.

## 2.97.0

### Patch Changes

- Fixed an issue where the `push` and `push-status` commands displayed a JSON parse error instead of the HTTP status when Reunite answered with an error page that is not JSON, such as a `502 Bad Gateway` page.
- Updated @redocly/openapi-core to v2.97.0.

## 2.96.0

### Patch Changes

- Updated @redocly/config to v0.91.1.
- Updated @redocly/openapi-core to v2.96.0.

## 2.95.1

### Patch Changes

- Updated @redocly/config to v0.90.0.
- Updated @redocly/openapi-core to v2.95.1.

## 2.95.0

### Patch Changes

- Updated @redocly/openapi-core to v2.95.0.

## 2.94.1

### Patch Changes

- Updated @redocly/openapi-core to v2.94.1.

## 2.94.0

### Minor Changes

- Added an optional `fetch` argument to `RedoclyOAuthClient`, `RedoclyOAuthDeviceFlow`, and `PlatformApiClient`, and an optional `fetch` parameter to `fetchRemoteScorecardAndPlugins`.
  Pass it to send the login, token, and scorecard requests through your own HTTP client, for example to use its proxy and certificate settings.

### Patch Changes

- Fixed an issue where two processes that refreshed the same login at once could both end the session, so the user had to log in again.
  Processes that share the credentials file refresh the token one at a time.
- Fixed an issue where a session check that could not reach Redocly still refreshed the access token.
  The token is refreshed only when Redocly rejects it.
- Fixed an issue where `getPlatformUrl`, and with it the `login`, `project`, and `scorecard-classic` commands, ignored `scorecardClassic.fromProjectUrl`, so a project outside the US region resolved to the US platform.
  `scorecard-classic` also logs in to the platform of the `--project-url` project when no `residency` is configured.
- Fixed an issue where fetching a remote scorecard or its plugins could wait without limit when Redocly did not answer.
  A plugins download that does not finish in 30 seconds is skipped, and the scorecard runs without the plugins.
- Updated @redocly/openapi-core to v2.94.0.

## 2.93.0

### Patch Changes

- Fixed an issue where the `login` and `scorecard-classic` commands with the `--verbose` option printed `undefined` instead of the reason why the login failed.
- Fixed an issue where the `push` and `push-status` commands sometimes failed with a `fetch failed` network error.
- Updated @redocly/openapi-core to v2.93.0.

## 2.92.0

### Minor Changes

- Added authentication of the `push` and `push-status` commands in GitHub Actions without an API key, using the GitHub OIDC token of the workflow.
- Added support for a `redocly login` session in the `push` and `push-status` commands.

### Patch Changes

- Updated @redocly/config to v0.88.0.
- Updated @redocly/openapi-core to v2.92.0.

## 2.91.0

### Patch Changes

- Updated @redocly/config to v0.87.0.
- Updated @redocly/openapi-core to v2.91.0.

## 2.90.0

### Patch Changes

- Updated @redocly/config to v0.86.0.
- Updated @redocly/openapi-core to v2.90.0.

## 2.89.0

### Minor Changes

- Removed support for Node.js 20, which reached end-of-life on April 30, 2026.
  Update to Node.js 22.13.0 or higher.

### Patch Changes

- Updated @redocly/config to v0.84.0.
- Updated @redocly/openapi-core to v2.89.0.

## 2.88.0

### Patch Changes

- Updated @redocly/openapi-core to v2.88.0.

## 2.87.0

### Patch Changes

- Updated @redocly/config to v0.81.0.
- Updated @redocly/openapi-core to v2.87.0.

## 2.86.0

### Patch Changes

- Updated @redocly/config to v0.79.2.
- Updated @redocly/openapi-core to v2.86.0.

## 2.85.0

### Patch Changes

- Updated @redocly/config to v0.79.1.
- Updated @redocly/openapi-core to v2.85.0.

## 2.84.0

### Patch Changes

- Updated @redocly/config to v0.79.0.
- Updated the `project clone` command to address the project by its organization and project IDs in the Git remote URL, also when the project is given by slugs.

  Updated the `project pr create` and `project pr status` commands to call the Redocly platform API by IDs, and to show the Git command that switches a clone made with slugs to IDs.

- Updated @redocly/openapi-core to v2.84.0.

## 2.83.0

### Patch Changes

- Updated @redocly/config to v0.76.0.
- Updated @redocly/config to v0.77.0.
- Updated @redocly/openapi-core to v2.83.0.

## 2.82.0

### Patch Changes

- Updated @redocly/openapi-core to v2.82.0.

## 2.81.0

### Minor Changes

- Added the `getAuthState` method to `RedoclyOAuthClient` to report why a stored session can't be used, such as an expired session or an unreachable platform.
  The client also accepts a custom credentials store and a function that opens the browser during device login; the login stops when that function resolves to `false`.
- Added `RemoteScorecardError`, which `fetchRemoteScorecardAndPlugins` throws with a `reason` for the failure, such as missing access or an unreachable platform.
- Replaced `RedoclyOAuthDeviceFlow.verifyToken` with `getTokenStatus`, which returns `'valid'`, `'expired'`, or `'unreachable'` instead of a boolean.
  If you call `verifyToken`, call `getTokenStatus` and check for `'valid'` instead of `true`.

### Patch Changes

- Fixed commands that reported you as logged out when another Redocly CLI or editor process refreshed the same login session at the same time.
  A refreshed session is now also used when the credentials file can't be updated.
- Updated @redocly/openapi-core to v2.81.0.

## 2.80.0

### Patch Changes

- Updated @redocly/config to v0.75.0.
- Updated @redocly/openapi-core to v2.80.0.

## 2.79.0

### Patch Changes

- Updated @redocly/openapi-core to v2.79.0.

## 2.78.0

### Patch Changes

- Updated @redocly/config to v0.74.0.
- Updated @redocly/openapi-core to v2.78.0.

## 2.77.0

### Patch Changes

- Fixed an issue where the `push-status` and `push --wait-for-deployment` commands did not show why a deployment to Redocly platform failed.
  The error message lists the failed checks, and the command output includes the link checker result.
- Updated @redocly/config to v0.72.1.
- Updated @redocly/openapi-core to v2.77.0.

## 2.76.0

### Minor Changes

- Renamed the `@redocly/reunite-integration` package to `@redocly/platform-integration`, and its `Reunite*` exports to `Platform*`: `ReuniteApi`, `ReuniteApiClient`, `ReuniteApiError`, `InvalidReuniteUrlError`, `REUNITE_URLS`, `getReuniteUrl`, and `isValidReuniteUrl`.

### Patch Changes

- Updated @redocly/openapi-core to v2.76.0.

## 2.75.0

### Patch Changes

- Updated @redocly/openapi-core to v2.75.0.

## 2.74.0

### Patch Changes

- Updated @redocly/openapi-core to v2.74.0.

## 2.73.0

### Patch Changes

- Updated @redocly/openapi-core to v2.73.0.

## 2.72.1

### Patch Changes

- Updated @redocly/openapi-core to v2.72.1.

## 2.72.0

### Patch Changes

- Updated @redocly/config to v0.69.0.
- Updated @redocly/openapi-core to v2.72.0.

## 2.71.2

### Patch Changes

- Updated @redocly/openapi-core to v2.71.2.

## 2.71.1

### Patch Changes

- Updated @redocly/openapi-core to v2.71.1.

## 2.71.0

### Minor Changes

- Added the early access `project pr create` and `project pr status` commands to open a pull request in Redocly platform for the current branch of a cloned project and to show its status.

### Patch Changes

- Updated @redocly/openapi-core to v2.71.0.

## 2.70.0

### Patch Changes

- Updated @redocly/openapi-core to v2.70.0.

## 2.69.0

### Patch Changes

- Updated @redocly/openapi-core to v2.69.0.

## 2.68.0

### Patch Changes

- Updated @redocly/openapi-core to v2.68.0.

## 2.67.1

### Patch Changes

- Updated @redocly/openapi-core to v2.67.1.

## 2.67.0

### Patch Changes

- Updated @redocly/openapi-core to v2.67.0.

## 2.66.1

### Patch Changes

- Updated @redocly/openapi-core to v2.66.1.

## 2.66.0

### Patch Changes

- Updated @redocly/config to v0.67.0.
- Updated @redocly/openapi-core to v2.66.0.

## 2.65.1

### Patch Changes

- Updated @redocly/openapi-core to v2.65.1.

## 2.65.0

### Patch Changes

- Updated @redocly/openapi-core to v2.65.0.

## 2.64.1

### Patch Changes

- Updated @redocly/openapi-core to v2.64.1.

## 2.64.0

### Patch Changes

- Updated `@redocly/config` to v0.66.0.
- Updated @redocly/openapi-core to v2.64.0.

## 2.63.0

### Patch Changes

- Updated @redocly/openapi-core to v2.63.0.

## 2.62.2

### Patch Changes

- Fixed an issue where the `login` and `push` did not exit after a request through a proxy timed out.
- Fixed an issue where the `login`, `push`, and other Reunite commands failed on Node.js 26.
  Updated `undici` to the `7.30.0` version.
- Updated @redocly/openapi-core to v2.62.2.

## 2.62.1

### Patch Changes

- Updated @redocly/openapi-core to v2.62.1.

## 2.62.0

### Minor Changes

- Added the early access `project clone` command to work with a Redocly-hosted Reunite project as a Git repository.

### Patch Changes

- Updated @redocly/openapi-core to v2.62.0.

## 2.61.0

### Patch Changes

- Updated `@redocly/config` to `v0.65.0`.
- Updated @redocly/openapi-core to v2.61.0.

## 2.60.0

### Patch Changes

- Updated @redocly/openapi-core to v2.60.0.

## 2.59.0

### Patch Changes

- Updated `@redocly/config` to `v0.62.0`.
- Updated @redocly/openapi-core to v2.59.0.

## 2.58.2

### Patch Changes

- Updated @redocly/openapi-core to v2.58.2.

## 2.58.1

### Patch Changes

- Updated `@redocly/config` to `v0.61.1`.
- Updated @redocly/openapi-core to v2.58.1.

## 2.58.0

### Minor Changes

- Resolved organization and project slugs to IDs in the `push` and `push-status` commands before calling the Reunite API, with a deprecation notice that shows the IDs to use.
  The `--organization` and `--project` options now expect the IDs from the organization and project settings pages in Reunite; slugs are still accepted but deprecated.

### Patch Changes

- Updated @redocly/openapi-core to v2.58.0.

## 2.57.0

### Patch Changes

- Updated @redocly/openapi-core to v2.57.0.

## 2.56.1

### Patch Changes

- Updated @redocly/openapi-core to v2.56.1.

## 2.56.0

### Patch Changes

- Updated `undici` to the `6.29.0` version.
- Updated @redocly/config to v0.59.0.
- Updated @redocly/openapi-core to v2.56.0.

## 2.55.0

### Minor Changes

- Added the `--replace` option to the `push` command.
  `--replace` removes the files under the mount path that are not part of the push.

### Patch Changes

- Updated @redocly/config to v0.58.0.
- Updated @redocly/openapi-core to v2.55.0.

## 2.54.3

### Patch Changes

- Added the value of the `REDOCLY_ENVIRONMENT` environment variable to the `user-agent` header of the `login`, `push`, and `push-status` requests.
- Updated @redocly/openapi-core to v2.54.3.

## 2.54.2

### Patch Changes

- Updated @redocly/config to v0.57.0.
- Updated @redocly/openapi-core to v2.54.2.

## 2.54.1

### Patch Changes

- Republished the package with its compiled `lib` output.

  **Note**: Version 2.54.0 shipped without the `lib` output and cannot be imported. Upgrade to this version.

- Updated @redocly/openapi-core to v2.54.1.

## 2.54.0

### Minor Changes

- Added the `@redocly/reunite-integration` package that exposes the Reunite platform related code and types.

### Patch Changes

- Updated @redocly/openapi-core to v2.54.0.

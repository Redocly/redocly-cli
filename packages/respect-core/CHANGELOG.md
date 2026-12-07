# @redocly/respect-core

## 1.34.25

### Patch Changes

- Updated `js-yaml` to `4.3.3` and `undici` to `6.29.2`.
- Updated @redocly/openapi-core to v1.34.25.

## 1.34.24

### Patch Changes

- Updated @redocly/openapi-core to v1.34.24.

## 1.34.23

### Patch Changes

- Updated `undici` to `6.29.1`.
- Updated @redocly/openapi-core to v1.34.23.

## 1.34.22

### Patch Changes

- Updated @redocly/openapi-core to v1.34.22.

## 1.34.21

### Patch Changes

- Updated `handlebars` to `4.7.10`, `chokidar` to `4.0.3`, and `undici` to `6.29.0`.
- Updated @redocly/openapi-core to v1.34.21.

## 1.34.20

### Patch Changes

- Updated `js-yaml` to `4.3.2`, `undici` to `6.28.0`, `redoc` to `2.5.3`, `styled-components` to `6.5.3`, and the OpenTelemetry packages to `2.11.0`.
- Updated @redocly/openapi-core to v1.34.20.

## 1.34.19

### Patch Changes

- Updated `js-yaml` to the `4.3.1` version to resolve a denial-of-service vulnerability in YAML parsing.
  Applied NPM audit fix to prevent potential security vulnerabilities.
- Updated @redocly/openapi-core to v1.34.19.

## 1.34.18

### Patch Changes

- Updated `js-yaml` to the `4.3.0` version to resolve a denial-of-service vulnerability in YAML parsing.
  Applied NPM audit fix to prevent potential security vulnerabilities.
- Updated @redocly/openapi-core to v1.34.18.

## 1.34.17

### Patch Changes

- Fixed a code execution vulnerability where a crafted `$faker` expression in an Arazzo description could execute arbitrary JavaScript during Redocly Respect runs.
- Updated @redocly/openapi-core to v1.34.17.

## 1.34.16

### Patch Changes

- Updated `js-yaml` to the `4.2.0` version.
- Updated @redocly/openapi-core to v1.34.16.

## 1.34.15

### Patch Changes

- Updated @redocly/openapi-core to v1.34.15.

## 1.34.14

### Patch Changes

- Updated @redocly/openapi-core to v1.34.14.

## 1.34.13

### Patch Changes

- Updated @redocly/openapi-core to v1.34.13.

## 1.34.12

### Patch Changes

- Updated @redocly/openapi-core to v1.34.12.

## 1.34.11

### Patch Changes

- Updated `undici` to the `6.24.1` version to ensure improved performance, security, and compatibility.
- Updated @redocly/openapi-core to v1.34.11.

## 1.34.10

### Patch Changes

- Updated @redocly/openapi-core to v1.34.10.

## 1.34.9

### Patch Changes

- Updated @redocly/openapi-core to v1.34.9.

## 1.34.8

### Patch Changes

- Pinned runtime dependency and key tooling versions to improve v1 stability.
- Updated @redocly/openapi-core to v1.34.8.

## 1.34.7

### Patch Changes

- Updated @redocly/openapi-core to v1.34.7.

## 1.34.6

### Patch Changes

- Updated @redocly/openapi-core to v1.34.6.

## 1.34.5

### Patch Changes

- Updated `form-data` to 4.0.4 for Redocly CLI v1.
- Updated @redocly/openapi-core to v1.34.5.

## 1.34.4

### Patch Changes

- Resolved an issue where `dotenv@16.6.0` injected an unintended message into the output.
- Updated @redocly/openapi-core to v1.34.4.

## 1.34.3

### Patch Changes

- Updated @redocly/openapi-core to v1.34.3.

## 1.34.2

### Patch Changes

- Updated @redocly/openapi-core to v1.34.2.

## 1.34.1

### Patch Changes

- Improved OpenTelemetry data serialization.
- Updated @redocly/openapi-core to v1.34.1.

## 1.34.0

### Minor Changes

- Added global execution timeout timer to `respect` command execution to prevent infinite test runs. You can configure this timer using the `RESPECT_TIMEOUT` environment variable (defaults to 1 hour).

### Patch Changes

- Updated @redocly/openapi-core to v1.34.0.

## 1.33.1

### Patch Changes

- Fixed `generate-arazzo` command to properly handle output file paths. The `output-file` parameter must have a value when provided.
- Updated @redocly/openapi-core to v1.33.1.

## 1.33.0

### Minor Changes

- Added support for generating workflows from OpenAPI operations without operationIds. The `generate-arazzo` command now automatically generates operationPaths using the URL pattern: `{$sourceDescriptions.<name>.url}#/paths/<path>/<method>`.

### Patch Changes

- Updated @redocly/openapi-core to v1.33.0.

## 1.32.2

### Patch Changes

- Fixed step execution to respect severity levels when handling step failures. Previously, steps would always break workflow execution on failure when onFailure is omitted, but now they properly consider the configured severity level (e.g., `warn` | `off` severity allows subsequent steps to execute).
- Updated @redocly/openapi-core to v1.32.2.

## 1.32.1

### Patch Changes

- Added support for `basic`, `bearer`, and `apiKey` security schemes in workflow generation with `generate-arazzo` command.
- Updated @redocly/openapi-core to v1.32.1.

## 1.32.0

### Patch Changes

- Fixed an issue where JSON logs did not properly capture data from nested external workflows.
- Updated @redocly/openapi-core to v1.32.0.

## 1.31.3

### Patch Changes

- Updated @redocly/openapi-core to v1.31.3.

## 1.31.2

### Patch Changes

- Fixed `sourceDescription` name generation in `generate-arazzo` command when using OpenAPI files that contain multiple periods "." in their filenames.
- Updated @redocly/openapi-core to v1.31.2.

## 1.31.1

### Patch Changes

- Updated @redocly/openapi-core to v1.31.1.

## 1.31.0

### Minor Changes

- Added the `generate-arazzo` command to scaffold Arazzo description templates out of OpenAPI descriptions.
- Added the `respect` command to test APIs against Arazzo description files.

### Patch Changes

- Updated @redocly/openapi-core to v1.31.0.

# @redocly/client-generator

## 0.10.10

### Patch Changes

- Updated @redocly/openapi-core to v2.87.0.

## 0.10.9

### Patch Changes

- Fixed an issue where the `generate-client` command typed an `enum` of `type: integer` as a floating-point number in the `php`, `java`, `python`, and `go` clients.
  The `php` and `java` clients generate a native enum for a schema in `components` that is an integer `enum`.
- Fixed an issue where the `php` client of the `generate-client` command failed with the `could not be converted to string` error when a path parameter was an enum.
- Updated @redocly/openapi-core to v2.86.0.

## 0.10.8

### Patch Changes

- Updated @redocly/openapi-core to v2.85.0.

## 0.10.7

### Patch Changes

- Fixed an issue where the `generate-client` command typed a schema as `unknown` when its `$ref` pointed at a schema that was itself only a `$ref`.
- Fixed an issue where the `generate-client` command dropped the keywords next to a schema `$ref` in OpenAPI 3.1 and later descriptions.
  The generated types and schemas combine the `properties`, `required`, `allOf`, `oneOf`, and `anyOf` next to a `$ref` with the referenced schema.
  A schema in `components` that is only a `$ref` takes the `description` and `deprecated` written next to it.
- Updated @redocly/openapi-core to v2.84.0.

## 0.10.6

### Patch Changes

- Fixed an issue where the `generate-client` command failed when `errorMode: result` was set together with the `tanstack-query` or `swr` generator.
- Updated @redocly/openapi-core to v2.83.0.

## 0.10.5

### Patch Changes

- Updated @redocly/openapi-core to v2.82.0.

## 0.10.4

### Patch Changes

- Updated @redocly/openapi-core to v2.81.0.

## 0.10.3

### Patch Changes

- Fixed type errors in the generated TypeScript client when a project's `tsconfig.json` didn't include the `DOM` lib.
- Updated @redocly/openapi-core to v2.80.0.

## 0.10.2

### Patch Changes

- Updated @redocly/openapi-core to v2.79.0.

## 0.10.1

### Patch Changes

- Updated @redocly/openapi-core to v2.78.0.

## 0.10.0

### Minor Changes

- Changed the usage telemetry event of the generated clients to the CloudEvent schema of the other Redocly CLI events.

### Patch Changes

- Updated @redocly/openapi-core to v2.77.0.

## 0.9.3

### Patch Changes

- Updated @redocly/openapi-core to v2.76.0.

## 0.9.2

### Patch Changes

- Fixed an issue where the generated PHP client threw a `TypeError` on a response with a `oneOf` or `anyOf` value without a discriminator.
- Fixed an issue where the generated PHP client named a type twice in a discriminated union whose member is itself a union, which PHP rejects.
- Updated @redocly/openapi-core to v2.75.0.

## 0.9.1

### Patch Changes

- Updated @redocly/openapi-core to v2.74.0.

## 0.9.0

### Minor Changes

- Added usage telemetry and the `onSettled` hook to the generated Go, Python, and PHP clients.
  Renamed a schema named `UsageTelemetry`, `UsageTelemetryOptions`, `UsageTelemetryEvent`, `NewUsageTelemetry`, or `FlushUsageTelemetry` in every generated client, for example to `UsageTelemetry_2`, so that it does not clash with the usage telemetry code.
  If your code uses one of these generated types, update its name.
- Added the `--report` option to the `generate-client` command.
  It writes a JSON file with the operations of each API and the warnings of the run, each with a stable kind.
  A custom or ejected generator gets `reportFinding` in its `run` input, to add its own warnings to the report.

  **Note:** `wrappableOperations` from `@redocly/client-generator/contracts/typescript` takes `reportFinding` as its third argument.
  A custom or ejected `swr` or `tanstack-query` generator must pass the `reportFinding` that its `run` receives.

### Patch Changes

- Fixed an issue where the generated PHP client threw `TimeoutError` for a refused connection instead of a transport error.
- Fixed an issue where the TypeScript usage telemetry counted 0 attempts for a call aborted before its first attempt, so an event had fewer attempts than calls.
- Fixed an issue where the generated PHP client retried a `POST` or `PATCH` without an `Idempotency-Key`, and retried a `501` or a `505` to `599`.
  The default retry follows the same rule as the other generated clients.

  **Note:** To retry a `POST` or `PATCH`, pass an `idempotencyKey` to the call, or pass a `retryOn` callable in `Config->retry`.

- Updated @redocly/openapi-core to v2.73.0.

## 0.8.1

### Patch Changes

- Updated @redocly/openapi-core to v2.72.1.

## 0.8.0

### Minor Changes

- Added the `java` generator to the `generate-client` command.

### Patch Changes

- Updated @redocly/openapi-core to v2.72.0.

## 0.7.13

### Patch Changes

- Fixed an issue where the generated TypeScript client lost usage telemetry counts when the telemetry endpoint was unreachable or returned a `408`, `429`, or `5xx` status.
  The client adds these counts to the next send.
- Updated @redocly/openapi-core to v2.71.2.

## 0.7.12

### Patch Changes

- Fixed `writeOnly` properties in response types, mock data that broke the API description, and generated code that failed strict type checks.
- Updated @redocly/openapi-core to v2.71.1.

## 0.7.11

### Patch Changes

- Updated @redocly/openapi-core to v2.71.0.

## 0.7.10

### Patch Changes

- Updated @redocly/openapi-core to v2.70.0.

## 0.7.9

### Patch Changes

- Updated @redocly/openapi-core to v2.69.0.

## 0.7.8

### Patch Changes

- Updated @redocly/openapi-core to v2.68.0.

## 0.7.7

### Patch Changes

- Updated @redocly/openapi-core to v2.67.1.

## 0.7.6

### Patch Changes

- Updated @redocly/openapi-core to v2.67.0.

## 0.7.5

### Patch Changes

- Fixed an issue where the generated PHP and Python clients failed when a discriminator mapping pointed to a schema that is itself a `oneOf`.
- Updated @redocly/openapi-core to v2.66.1.

## 0.7.4

### Patch Changes

- Updated @redocly/openapi-core to v2.66.0.

## 0.7.3

### Patch Changes

- Updated @redocly/openapi-core to v2.65.1.

## 0.7.2

### Patch Changes

- Updated @redocly/openapi-core to v2.65.0.

## 0.7.1

### Patch Changes

- Updated @redocly/openapi-core to v2.64.1.

## 0.7.0

### Minor Changes

- Added the `onSettled` middleware hook to the generated TypeScript client.
  Added the `client.telemetry` option to the `generate-client` command.

### Patch Changes

- Updated @redocly/openapi-core to v2.64.0.

## 0.6.0

### Minor Changes

- Added the `body-link` pagination style to the `generate-client` command.
  Generated clients use it to follow the next page URL from a field in the response, set with the `nextLink` option.

  The `tanstack-query` generator also creates infinite query options for these operations.

### Patch Changes

- Fixed request timeouts in the generated TypeScript client for older browsers that don't support `AbortSignal.timeout()` or `AbortSignal.any()`. Timed-out requests correctly throw `TimeoutError` instead of `AbortError` in Chrome 103–123.
- Fixed an issue where the generated Go client sent duplicate query parameters when it followed a next page link.
- Updated @redocly/openapi-core to v2.63.0.

## 0.5.3

### Patch Changes

- Updated @redocly/openapi-core to v2.62.2.

## 0.5.2

### Patch Changes

- Updated @redocly/openapi-core to v2.62.1.

## 0.5.1

### Patch Changes

- Updated @redocly/openapi-core to v2.62.0.

## 0.5.0

### Minor Changes

- Added pass-through stream request bodies to the generated TypeScript, Python, Go, and PHP clients.
  A stream body is sent as is in one attempt, and the caller's `Content-Type` wins over the one in the API description.

### Patch Changes

- Updated @redocly/openapi-core to v2.61.0.

## 0.4.25

### Patch Changes

- Updated @redocly/openapi-core to v2.60.0.

## 0.4.24

### Patch Changes

- Updated @redocly/openapi-core to v2.59.0.

## 0.4.23

### Patch Changes

- Fixed an issue where the generated PHP client failed with `Undefined constant "OPERATIONS"` when OPcache preload was enabled.
- Updated @redocly/openapi-core to v2.58.2.

## 0.4.22

### Patch Changes

- Updated @redocly/openapi-core to v2.58.1.

## 0.4.21

### Patch Changes

- Updated @redocly/openapi-core to v2.58.0.

## 0.4.20

### Patch Changes

- Updated @redocly/openapi-core to v2.57.0.

## 0.4.19

### Patch Changes

- Updated @redocly/openapi-core to v2.56.1.

## 0.4.18

### Patch Changes

- Fixed the `codeSamples` overlay so it applies to paths that contain a quote and to path items defined in `components.pathItems`, and adds the samples of a path item that several paths share only once.
- Updated @redocly/openapi-core to v2.56.0.

## 0.4.17

### Patch Changes

- Updated @redocly/openapi-core to v2.55.0.

## 0.4.16

### Patch Changes

- Fixed an issue where generated clients attempted to parse compressed archives (`application/gzip`, `application/x-tar`), PDF files, Office documents, audio, video and font responses as JSON instead of decoding them as binary.
- Updated @redocly/openapi-core to v2.54.3.

## 0.4.15

### Patch Changes

- Updated @redocly/openapi-core to v2.54.2.

## 0.4.14

### Patch Changes

- Updated @redocly/openapi-core to v2.54.1.

## 0.4.13

### Patch Changes

- Updated @redocly/openapi-core to v2.54.0.

## 0.4.12

### Patch Changes

- Updated @redocly/openapi-core to v2.53.3.

## 0.4.11

### Patch Changes

- Updated @redocly/openapi-core to v2.53.2.

## 0.4.10

### Patch Changes

- Updated @redocly/openapi-core to v2.53.1.

## 0.4.9

### Patch Changes

- Updated @redocly/openapi-core to v2.53.0.

## 0.4.8

### Patch Changes

- Updated @redocly/openapi-core to v2.52.1.

## 0.4.7

### Patch Changes

- Updated @redocly/openapi-core to v2.52.0.

## 0.4.6

### Patch Changes

- Updated @redocly/openapi-core to v2.51.2.

## 0.4.5

### Patch Changes

- Updated @redocly/openapi-core to v2.51.1.

## 0.4.4

### Patch Changes

- Updated @redocly/openapi-core to v2.51.0.

## 0.4.3

### Patch Changes

- Updated @redocly/openapi-core to v2.50.0.

## 0.4.2

### Patch Changes

- Updated @redocly/openapi-core to v2.49.1.

## 0.4.1

### Patch Changes

- Updated @redocly/openapi-core to v2.49.0.

## 0.4.0

### Minor Changes

- Added agent-friendly client generation: `python`, `go`, `php`, and `cli` generators beside the TypeScript client, each self-documenting with `--docs`, configurable per generator, and available as source in your own repository through `eject-generator`.

### Patch Changes

- Updated @redocly/openapi-core to v2.48.0.

## 0.3.8

### Patch Changes

- Updated @redocly/openapi-core to v2.47.0.

## 0.3.7

### Patch Changes

- Updated @redocly/openapi-core to v2.46.2.

## 0.3.6

### Patch Changes

- Updated @redocly/openapi-core to v2.46.1.

## 0.3.5

### Patch Changes

- Updated @redocly/openapi-core to v2.46.0.

## 0.3.4

### Patch Changes

- Updated @redocly/openapi-core to v2.45.1.

## 0.3.3

### Patch Changes

- Updated @redocly/openapi-core to v2.45.0.

## 0.3.2

### Patch Changes

- Updated @redocly/openapi-core to v2.44.2.

## 0.3.1

### Patch Changes

- Updated @redocly/openapi-core to v2.44.1.

## 0.3.0

### Minor Changes

- Added an opt-in success envelope to throw-mode calls.

### Patch Changes

- Updated @redocly/openapi-core to v2.44.0.

## 0.2.1

### Patch Changes

- Updated @redocly/openapi-core to v2.43.3.

## 0.2.0

### Minor Changes

- Added three request-hardening options to generated clients: `timeout` aborts slow attempts (a fresh budget per retry attempt, composable with your own `AbortSignal`; failures surface as a structured `TimeoutError` carrying the operation, budget, and attempt), `idempotencyKey` stamps POST/PATCH requests with a stable `Idempotency-Key` header and makes their retries safe under the default policy, and an `X-Redocly-Client` identification header is sent outside browsers (override or disable it with `clientHeader`). The default retry predicate is now exported as `defaultRetryOn` so custom `retryOn` rules can compose with it instead of replacing it.

### Patch Changes

- Fixed request bodies to be sent with the operation's declared content type (for example `application/merge-patch+json`) instead of always `application/json`, and pagination pointers (`items`, `nextCursor`, `hasMore`) to resolve through `allOf` response schemas, so collection schemas composed from a shared base no longer need flattening.
- Updated @redocly/openapi-core to v2.43.2.

## 0.1.2

### Patch Changes

- Updated @redocly/openapi-core to v2.43.1.

## 0.1.1

### Patch Changes

- Updated @redocly/openapi-core to v2.43.0.

## 0.1.0

### Minor Changes

- Added an experimental `generate-client` command that generates a typed, zero-dependency TypeScript client from an OpenAPI description — auth, retries, middleware, typed SSE streaming, pagination, and multipart included — plus optional companion generators for Zod validation, TanStack Query and SWR hooks, MSW mocks, and date transformers.
  See the [`generate-client` command reference](https://redocly.com/docs/cli/commands/generate-client) and the [Use the generated client](https://redocly.com/docs/cli/guides/use-generated-client) guide.

### Patch Changes

- Updated @redocly/openapi-core to v2.42.0.

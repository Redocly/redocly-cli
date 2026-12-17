import type {
  CollectSpecData,
  Config as RedoclyConfig,
  Document,
  detectSpec,
} from '@redocly/openapi-core';

import type { ArgsStyle, CustomGenerator, OutputMode } from './generators/types.js';
import type { PaginationConfig } from './pagination.js';

export type GenerateClientOptions = {
  /** Path or URL to the OpenAPI description (or an `apis:` alias from `redocly.yaml`). */
  api: string;
  output: string;
  /** Resolved Redocly config for spec loading. */
  config?: RedoclyConfig;
  /** Receives the loaded API description; the `redocly` CLI reports its spec version in telemetry. */
  collectSpecData?: CollectSpecData;
  /**
   * How the generated client is partitioned across files. Defaults to `single`
   * (one self-contained file).
   */
  outputMode?: OutputMode;
  /**
   * How operation inputs are passed to each generated function/method:
   * `'flat'` (default) spreads path params as positional args followed by
   * `params`/`body`/`headers` slots; `'grouped'` bundles every input into a single
   * `args` object. The per-call `init` argument stays separate in both styles.
   */
  argsStyle?: ArgsStyle;
  /**
   * Override the BASE URL inlined into the generated runtime. When omitted,
   * the value is derived from `servers[0].url` in the source OpenAPI description.
   * Validation (e.g. `new URL(value)`) is the caller's responsibility — the
   * CLI handler validates before calling.
   */
  serverUrl?: string;
  /**
   * Error-handling shape of the generated client. `'throw'` (default) throws
   * `ApiError` on non-2xx responses; `'result'` returns a discriminated
   * `{ data, error, response }` whose `error` is typed from the spec's 4xx/5xx
   * response bodies.
   */
  errorMode?: 'throw' | 'result';
  /**
   * How `format: date-time`/`date` string fields are typed. `'string'` (default)
   * keeps the ISO wire shape; `'Date'` emits a `Date` reference. Opt-in — pair with
   * the `transformers` generator so the runtime value matches the type. The
   * generated client stays zero-dep (`Date` is a web standard).
   */
  dateType?: 'string' | 'Date';
  /**
   * How the `mock` generator produces data. `'static'` (default) inlines deterministic
   * literals (zero-dep, contract-faithful); `'faker'` emits `@faker-js/faker` calls for
   * realistic data — making `@faker-js/faker` the consumer's dev-dep. Factory signatures
   * are identical across modes, so a consumer can flip this without changing call sites.
   */
  mockData?: 'static' | 'faker';
  /**
   * Seed for faker-mode mocks. When set, the mock module emits a top-level
   * `faker.seed(<n>)` so generated data is reproducible across runs. Ignored in static mode.
   */
  mockSeed?: number;
  /** Leading element for every tanstack-query key — namespaces the cache when several
   * generated APIs share one QueryClient (operationIds may collide across APIs). */
  queryKeyPrefix?: string;
  telemetry?: 'on' | 'off';
  /**
   * Generators to run, in order. Defaults to `['typescript']`. Each entry is a built-in name
   * (`typescript`/`zod`/`tanstack-query`/`swr`/`transformers`/`mock`), the `name` of an inline
   * `customGenerators` entry, or an import specifier (a path or package) for a custom generator.
   */
  generators?: string[];
  /**
   * Inline custom generators (the experimental plugin API), registered before resolution so they
   * can be selected in `generators` by `name`. Authored with `defineGenerator` from
   * `@redocly/client-generator`. Path/package specifiers in `generators` don't need this.
   */
  customGenerators?: CustomGenerator[];
  /**
   * Directory that relative-path generator specifiers resolve against (typically the config file's
   * location). Defaults to the current working directory.
   */
  configDir?: string;
  /**
   * Path to a publisher setup module (a file default-exporting `{ config, middleware }`)
   * that gets included into the generated client — pre-configures defaults such as the
   * server URL, retries, headers, and middleware. Resolved against `configDir`. Works
   * across all output modes.
   */
  setup?: string;
  /** Runtime distribution: `'inline'` (default) embeds the runtime in the generated
   * file; `'module'` writes it as real files in a `runtime/` folder beside the client. */
  runtime?: 'inline' | 'module';
  /** Extension in generated relative imports. `'js'` (default) suits tsc and bundlers;
   * `'ts'` suits runtimes that resolve specifiers literally, like Node's built-in
   * type stripping (`node client.ts`). */
  importExt?: 'js' | 'ts';
  /** Package clause of the `go` generator's output. Defaults to `client`. */
  goPackage?: string;
  /**
   * Path of a COMPOSED cli entry spanning every api that selects the `cli` generator —
   * one binary, each api behind its alias as a namespace. Read by the `redocly` CLI
   * across apis (top-level `client` block only); `generateClient(...)` itself ignores it.
   */
  cliOutput?: string;
  /**
   * Per-generator options, keyed by generator name — validated against the schema the
   * generator declares (`GeneratorOptionsSchema`) before it runs. Config-only, like
   * `pagination`: a generator's option set is its own vocabulary, not a CLI flag.
   */
  options?: Record<string, Record<string, unknown>>;
  /**
   * Emit `<output stem>.code-samples.yaml` — an OpenAPI Overlay adding per-operation
   * `x-codeSamples` collected from every selected generator that implements `sample()`.
   * Config-only (`client.codeSamples`), like `pagination`.
   */
  codeSamples?: boolean;
  /**
   * Also write reference documentation for what this run generates: one Markdown page per
   * selected generator that implements the `docs` hook (`<stem>.cli.md` for the CLI,
   * `<stem>.python.md` for the Python SDK, and so on). One switch for every language, so a
   * newly documented generator needs no new flag. The `--docs` flag sets it too.
   */
  docs?: boolean;
  /** Emit YAML front matter carrying the title above each documentation page, for docs
   * sites that expect it. Config-only. */
  docsFrontmatter?: boolean;
  /**
   * Auto-pagination rules: a convention rule (applied to every operation it
   * structurally fits), per-operation overrides, and `exclude`d operationIds —
   * resolved together with each operation's `x-redoclyPagination` extension (per-op config >
   * extension > convention). Paginated operations gain typed `.pages()`/`.items()`
   * iterators. Verified statically: an explicit rule that doesn't fit its operation
   * fails generation.
   */
  pagination?: PaginationConfig;
  /** Receives each warning of the run when it is logged. */
  onFinding?: (finding: GenerateClientFinding) => void;
};

/**
 * What a warning is about. A tool can act on the kind, which stays stable across releases,
 * instead of on the message.
 */
export type GenerateClientFindingKind =
  | 'operation-skipped'
  | 'name-changed'
  | 'option-ignored'
  | 'generator-replaced'
  | 'description-ignored'
  | 'undocumented-header'
  | 'browser-unsupported'
  | 'command-shadowed';

/** A warning of a `generateClient` run. `operations` holds the ids of the operations it names. */
export type GenerateClientFinding = {
  kind: GenerateClientFindingKind;
  message: string;
  operations: string[];
};

/**
 * A partial generation config: the shape of a `redocly.yaml` `client` block or a set
 * of CLI flag overrides. `mergeConfig` (config-file.ts) layers these onto each other,
 * and the caller supplies `api`/`output` when invoking `generateClient(...)`.
 */
export type GenerateClientConfig = Partial<GenerateClientOptions>;

export type GenerateClientResult = {
  /** The `--output` anchor path (the entry file in multi-file modes). */
  outputPath: string;
  /** Total bytes written across every generated file. */
  bytes: number;
  /** Every file written to disk (single-element in `single` mode). */
  files: Array<{ path: string; bytes: number }>;
  /**
   * Every operation of the API. `id` is the operationId, or the generated name when the
   * description has none; findings and telemetry events name an operation by it. `name` is the
   * identifier in the TypeScript client, which the other generators derive their names from.
   */
  operations: Array<{ id: string; name: string }>;
};

export type LoadResult = {
  /** The bundled description, with its `$ref`s kept. */
  document: Document;
  /** The detected input spec version (e.g. 'oas2', 'oas3_0', 'oas3_1', 'oas3_2'). */
  version: ReturnType<typeof detectSpec>;
};

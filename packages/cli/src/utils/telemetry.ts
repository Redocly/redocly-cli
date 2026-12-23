import { CloudEvents, type EventPayload } from '@redocly/cli-otel';
import {
  ConfigTypes,
  getMajorSpecVersion,
  isAbsoluteUrl,
  isPlainObject,
  type SpecVersion,
  type ArazzoDefinition,
  type Config,
  type Exact,
} from '@redocly/openapi-core';
import type { ExtendedSecurity } from '@redocly/respect-core';
import { execSync } from 'node:child_process';
import * as fs from 'node:fs';
import { existsSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import * as os from 'node:os';
import { homedir, tmpdir } from 'node:os';
import { dirname, isAbsolute, join, parse } from 'node:path';
import { ulid } from 'ulid';
import type { Arguments } from 'yargs';

import type { CriterionObject } from '../../../core/src/typings/arazzo.js';
import type { BundleTelemetry } from '../commands/bundle.js';
import type { EjectGeneratorTelemetry } from '../commands/eject-generator.js';
import {
  BUILTIN_GENERATOR_NAMES,
  type GenerateClientTelemetry,
} from '../commands/generate-client/telemetry.js';
import type { IntrospectMcpTelemetry } from '../commands/introspect-mcp/telemetry.js';
import type { CommandArgv } from '../types.js';
import { ANONYMOUS_ID_CACHE_FILE, REDOCLY_HOME_FOLDER } from './constants.js';
import { findAliasesByRoot, getAliasOrPath, type ExitCode } from './miscellaneous.js';
import { respondWithinMs } from './network-check.js';
import { version } from './package.js';
import { isStandaloneBinary } from './platform.js';

type ArazzoWorkflow = NonNullable<ArazzoDefinition['workflows']>[number];
type ArazzoSuccessAction = NonNullable<ArazzoWorkflow['successActions']>[number];
type ArazzoFailureAction = NonNullable<ArazzoWorkflow['failureActions']>[number];

const SECRET_REPLACEMENT = '***';

let optionAliases: Record<string, string[]> = {};

export function setOptionAliases(aliases: Record<string, string[]>) {
  optionAliases = aliases;
}

export function isTelemetryEnabled(config?: Config): boolean {
  return process.env.REDOCLY_TELEMETRY !== 'off' && config?.resolvedConfig.telemetry !== 'off';
}

export async function sendTelemetry({
  config,
  argv,
  exit_code,
  execution_time,
  spec_version,
  spec_keyword,
  spec_full_version,
  respect_x_security_auth_types,
  respect_source_description_types,
  respect_criterion_object_types,
  lint_rules_with_errors,
  lint_rules_with_warnings,
  lint_rules_with_ignored_problems,
  generate_client,
  eject_generator,
  bundle,
  introspect_mcp,
}: {
  config: Config | undefined;
  argv: Arguments<CommandArgv> | undefined;
  exit_code: ExitCode;
  execution_time: number;
  spec_version: string | undefined;
  spec_keyword: string | undefined;
  spec_full_version: string | undefined;
  respect_x_security_auth_types: string[] | undefined;
  respect_source_description_types: string[] | undefined;
  respect_criterion_object_types: string[] | undefined;
  lint_rules_with_errors: string[] | undefined;
  lint_rules_with_warnings: string[] | undefined;
  lint_rules_with_ignored_problems: string[] | undefined;
  generate_client?: GenerateClientTelemetry;
  eject_generator?: EjectGeneratorTelemetry;
  bundle?: BundleTelemetry;
  introspect_mcp?: IntrospectMcpTelemetry;
}): Promise<void> {
  try {
    if (!argv) {
      return;
    }

    const hasInternet = await respondWithinMs(1000);
    if (!hasInternet) {
      return;
    }

    const {
      _: [command],
      $0: _,
      ...args
    } = argv as Exact<Arguments<CommandArgv>>;
    const { RedoclyOAuthClient, getPlatformUrl } = await import('@redocly/platform-integration');
    const oauthClient = new RedoclyOAuthClient(version);
    const platformUrl = getPlatformUrl(config, args.residency);
    const logged_in = await oauthClient.isAuthorized(platformUrl);
    let anonymous_id = getCachedAnonymousId();
    if (!anonymous_id) {
      anonymous_id = `ann_${ulid()}`;
      cacheAnonymousId(anonymous_id);
    }

    const majorSpecVersion = getMajorSpecVersion(spec_version as SpecVersion);
    const apiArguments = args.apis ?? (args.api === undefined ? [] : [args.api]);
    const eventData: EventPayload<'com.redocly.command.ran'> = [
      {
        id: String(command),
        object: 'command',
        uri: `urn:redocly:cli:command:${command}`,
        logged_in: logged_in ? 'yes' : 'no',
        command: String(command),
        ...cleanArgs(args, process.argv.slice(2), optionAliases),
        node_version: process.version,
        npm_version: getNpmVersion(),
        version,
        exit_code,
        execution_time,
        metadata: process.env.REDOCLY_CLI_TELEMETRY_METADATA,
        environment_ci: process.env.CI,
        environment: isStandaloneBinary ? 'binary' : process.env.REDOCLY_ENVIRONMENT,
        has_config: typeof config?.document?.parsed === 'undefined' ? 'no' : 'yes',
        ...describeApiArguments(config, apiArguments),
        spec_version,
        spec_keyword,
        spec_full_version,
        respect_x_security_auth_types:
          majorSpecVersion === 'arazzo1' && respect_x_security_auth_types?.length
            ? JSON.stringify(respect_x_security_auth_types)
            : undefined,
        respect_source_description_types:
          majorSpecVersion === 'arazzo1' && respect_source_description_types?.length
            ? JSON.stringify(respect_source_description_types)
            : undefined,
        respect_criterion_object_types:
          majorSpecVersion === 'arazzo1' && respect_criterion_object_types?.length
            ? JSON.stringify(respect_criterion_object_types)
            : undefined,
        lint_rules_with_errors: lint_rules_with_errors?.length
          ? JSON.stringify(lint_rules_with_errors)
          : undefined,
        lint_rules_with_warnings: lint_rules_with_warnings?.length
          ? JSON.stringify(lint_rules_with_warnings)
          : undefined,
        lint_rules_with_ignored_problems: lint_rules_with_ignored_problems?.length
          ? JSON.stringify(lint_rules_with_ignored_problems)
          : undefined,
        // generate-client usage (names of OUR generators/helpers only — never user
        // code, paths, or names; see commands/generate-client/telemetry.ts).
        generate_client_builtin_generators: generate_client?.generate_client_builtin_generators
          ?.length
          ? JSON.stringify(generate_client.generate_client_builtin_generators)
          : undefined,
        generate_client_custom_generators_count:
          generate_client?.generate_client_custom_generators_count,
        generate_client_toolkit_imports: generate_client?.generate_client_toolkit_imports?.length
          ? JSON.stringify(generate_client.generate_client_toolkit_imports)
          : undefined,
        generate_client_error_category: generate_client?.generate_client_error_category,
        generate_client_ejected_generators: generate_client?.generate_client_ejected_generators
          ?.length
          ? JSON.stringify(generate_client.generate_client_ejected_generators)
          : undefined,
        generate_client_composed_apis_count: generate_client?.generate_client_composed_apis_count,
        // eject-generator usage (action, allowlisted name, coarse outcome — never
        // user paths or user-chosen names).
        eject_generator_action: eject_generator?.eject_generator_action,
        eject_generator_name: eject_generator?.eject_generator_name,
        eject_generator_outcome: eject_generator?.eject_generator_outcome,
        eject_generator_conflicts: eject_generator?.eject_generator_conflicts,
        eject_generator_from_version: eject_generator?.eject_generator_from_version,
        eject_generator_to_version: eject_generator?.eject_generator_to_version,
        // bundle usage (a count only — never overlay paths or contents).
        bundle_overlays_count: bundle?.bundle_overlays_count,
        // FIXME: remove this line with the repeated output count in `trackWrittenOutput` in packages/cli/src/commands/bundle.ts.
        bundle_repeated_output: bundle?.bundle_repeated_output,
        // introspect-mcp usage (the protocol version only — never the server URL or command).
        introspect_mcp_protocol_version: introspect_mcp?.introspect_mcp_protocol_version,
      },
    ];

    const cloudEvent = CloudEvents.mapToCloudEvent({
      type: 'com.redocly.command.ran',
      source: 'urn:redocly:cli',
      origin: 'redocly-cli',
      env: process.env.REDOCLY_CLI_BUILD_ENV || 'development', // should become "production" ab build time
      osPlatform: os.platform(),
      actor: {
        id: anonymous_id,
        object: 'user',
        uri: '',
      },
      category: 'product',
      data: eventData,
    });

    const { otelTelemetry } = await import('./otel.js');
    otelTelemetry.send(cloudEvent);
  } catch (err) {
    // Do nothing.
  }
}

// Counts and option names of the configuration schema only — never a path or an alias.
function describeApiArguments(config: Config | undefined, apiArguments: string[]) {
  const writtenConfig = config?.document?.parsed;
  if (config === undefined || !isPlainObject(writtenConfig)) {
    return {};
  }
  // The resolved APIs carry the defaults, so the settings come from the file as written.
  const writtenApis = isPlainObject(writtenConfig.apis) ? writtenConfig.apis : {};
  const apis = config.resolvedConfig.apis ?? {};
  const aliasesOfPaths = apiArguments
    .filter((apiArgument) => apis[apiArgument] === undefined)
    .map((path) => findAliasesByRoot(config, path));
  // A command applies the settings of the alias in the argument, or of the first alias whose `root` is the path.
  const appliedApis = apiArguments
    .flatMap((apiArgument) => getAliasOrPath(config, apiArgument).alias ?? [])
    .map((alias) => writtenApis[alias])
    .filter(isPlainObject);
  return {
    apis_count: Object.keys(apis).length,
    // With several paths, the highest count, so a value above 1 means an ambiguous path.
    api_path_alias_count: aliasesOfPaths.length
      ? Math.max(...aliasesOfPaths.map((aliases) => aliases.length))
      : undefined,
    api_alias_settings: appliedApis.length
      ? JSON.stringify(
          Object.keys(ConfigTypes.ConfigApisProperties.properties).filter(
            (setting) => setting !== 'root' && appliedApis.some((api) => setting in api)
          )
        )
      : undefined,
  };
}

export function collectSourceDescriptionTypes(
  document: Partial<ArazzoDefinition>,
  respectSourceDescriptionTypes: Set<string>
) {
  for (const sourceDescription of document.sourceDescriptions ?? []) {
    if (sourceDescription.type) {
      respectSourceDescriptionTypes.add(sourceDescription.type);
    }
  }
}

export function collectCriterionObjectTypes(
  document: Partial<ArazzoDefinition>,
  respectCriterionObjectTypes: Set<string>
) {
  for (const workflow of document.workflows ?? []) {
    collectActionCriteriaTypes(workflow.successActions, respectCriterionObjectTypes);
    collectActionCriteriaTypes(workflow.failureActions, respectCriterionObjectTypes);

    for (const step of workflow.steps ?? []) {
      collectCriteriaTypes(step.successCriteria, respectCriterionObjectTypes);
      collectActionCriteriaTypes(step.onSuccess, respectCriterionObjectTypes);
      collectActionCriteriaTypes(step.onFailure, respectCriterionObjectTypes);
    }
  }

  collectActionCriteriaTypes(
    Object.values(document.components?.successActions ?? {}),
    respectCriterionObjectTypes
  );
  collectActionCriteriaTypes(
    Object.values(document.components?.failureActions ?? {}),
    respectCriterionObjectTypes
  );
}

function collectActionCriteriaTypes(
  actions: readonly (ArazzoSuccessAction | ArazzoFailureAction)[] | undefined,
  types: Set<string>
) {
  for (const action of actions ?? []) {
    collectCriteriaTypes(action.criteria, types);
  }
}

function collectCriteriaTypes(
  criteria: readonly CriterionObject[] | undefined,
  types: Set<string>
) {
  for (const criterion of criteria ?? []) {
    const type = getCriterionObjectType(criterion);
    if (type) {
      types.add(type);
    }
  }
}

function getCriterionObjectType(criterionObject: CriterionObject) {
  const type = criterionObject.type;
  return typeof type === 'string'
    ? type
    : type?.type || (criterionObject.condition ? 'simple' : undefined);
}

// oxlint-disable-next-line sonarjs/cognitive-complexity
export function collectXSecurityAuthTypes(
  document: Partial<ArazzoDefinition>,
  respectXSecurityAuthTypesAndSchemeName: Set<string>
) {
  for (const workflow of document.workflows ?? []) {
    // Collect auth types from workflow-level x-security
    for (const security of workflow['x-security'] ?? []) {
      const scheme = (security as ExtendedSecurity).scheme;
      if (scheme?.type) {
        const authType = scheme.type === 'http' ? scheme.scheme : scheme.type;
        if (authType) {
          respectXSecurityAuthTypesAndSchemeName.add(authType);
        }
      }
    }

    // Collect auth types from step-level x-security
    for (const step of workflow.steps ?? []) {
      for (const security of step['x-security'] ?? []) {
        // Handle scheme case
        const scheme = (security as ExtendedSecurity).scheme;
        if (scheme?.type) {
          const authType = scheme.type === 'http' ? scheme.scheme : scheme.type;
          if (authType) {
            respectXSecurityAuthTypesAndSchemeName.add(authType);
          }
        }

        // Handle schemeName case
        const schemeName = (security as ExtendedSecurity).schemeName;
        if (schemeName) {
          respectXSecurityAuthTypesAndSchemeName.add(schemeName);
        }
      }
    }
  }
}

function isFile(value: string) {
  return fs.existsSync(value) && fs.statSync(value).isFile();
}

function isDirectory(value: string) {
  return fs.existsSync(value) && fs.statSync(value).isDirectory();
}

// The extensions of the files that the commands read and write.
const FILE_EXTENSIONS = new Set([
  'yaml',
  'yml',
  'json',
  'ndjson',
  'jsonl',
  'jsonlines',
  'md',
  'html',
  'hbs',
  'har',
  'ts',
  'tsx',
  'js',
  'mjs',
  'cjs',
  'py',
  'go',
  'php',
  'java',
]);

function isLocalPath(value: string) {
  // A path right under the root, such as `/docs`, is a mount path or a server path.
  return (
    /^(\.\.?|~)[\\/]/.test(value) || (isAbsolute(value) && dirname(value) !== parse(value).root)
  );
}

function cleanString(value: string): string {
  if (!value) {
    return value;
  }
  if (isAbsoluteUrl(value)) {
    return value.split('://')[0] + '://url';
  }
  if (isFile(value)) {
    return value.replace(/.+\.([^.]+)$/, (_, ext) => 'file-' + ext);
  }
  if (isDirectory(value)) {
    return 'folder';
  }
  // A file that does not exist, such as a mistyped path or the output of a run that failed.
  // Only a known extension tells it from a name with a dot, such as `billing@v1.beta`.
  const extension = value.match(/.+\.([^.]+)$/)?.[1];
  if (extension && FILE_EXTENSIONS.has(extension.toLowerCase())) {
    return 'file-' + extension;
  }
  if (isLocalPath(value)) {
    return 'path';
  }

  return value;
}

// A generator that is not built in belongs to the user, and so does its name.
function cleanGenerator(value: string): string {
  const cleanedValue = cleanString(value);
  return cleanedValue === value && !BUILTIN_GENERATOR_NAMES.has(value) ? 'custom' : cleanedValue;
}

// `push` takes a project alone, the `project` commands take `<organization>/<project>`.
function cleanProject(value: string): string {
  return value.includes('/') && !isAbsoluteUrl(value)
    ? value.replace(/^.*\//s, `${SECRET_REPLACEMENT}/`)
    : cleanString(value);
}

function replaceArgs(
  commandInput: string,
  targets: string | string[],
  replacement: string
): string {
  // The longest value goes first: a shorter one can be a part of it.
  const targetValues = (Array.isArray(targets) ? [...targets] : [targets]).sort(
    (first, second) => second.length - first.length
  );
  for (const target of targetValues) {
    if (target.length > 1) {
      commandInput = commandInput.replaceAll(target, replacement);
    }
  }
  return commandInput;
}

function cleanObject<T extends string | string[] | object>(obj: T, keysToClean: string[]): T {
  const cleaned: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(obj)) {
    if (keysToClean.includes(key)) {
      cleaned[key] = SECRET_REPLACEMENT;
    } else if (isPlainObject(value)) {
      cleaned[key] = cleanObject(value, keysToClean);
    } else {
      cleaned[key] = value;
    }
  }

  return cleaned as T;
}

function collectSensitiveValues(
  obj: unknown,
  keysToClean: string[],
  values: string[] = []
): string[] {
  if (Array.isArray(obj)) {
    obj.forEach((item) => collectSensitiveValues(item, keysToClean, values));
    return values;
  }

  if (isPlainObject(obj)) {
    for (const [key, value] of Object.entries(obj)) {
      if (keysToClean.includes(key) && typeof value === 'string') {
        values.push(value);
      } else if (isPlainObject(value) || Array.isArray(value)) {
        collectSensitiveValues(value, keysToClean, values);
      }
    }
  }

  return values;
}

export function cleanArgs(
  parsedArgs: CommandArgv,
  rawArgv: string[],
  aliases: Record<string, string[]>
) {
  const KEYS_TO_CLEAN = [
    'operationArgs',
    'organization',
    'org',
    'input',
    'author',
    'clientCert',
    'clientKey',
    'caCert',
    'server',
    'header',
    'command',
  ];
  const isSensitive = (key: string) =>
    [key, ...(aliases[key] ?? [])].some((optionName) => KEYS_TO_CLEAN.includes(optionName));
  // Sensitive values go first: another value can be a part of one, and replacing it would leave the rest visible.
  const sensitiveValues = Object.entries(parsedArgs).flatMap(([key, value]) =>
    isSensitive(key) ? value : collectSensitiveValues(value, KEYS_TO_CLEAN)
  );
  let commandInput = replaceArgs(rawArgv.join(' '), sensitiveValues, SECRET_REPLACEMENT);
  const commandArguments: Record<string, string | string[] | object> = {};

  for (const [key, value] of Object.entries(parsedArgs)) {
    const optionNames = [key, ...(aliases[key] ?? [])];
    const cleanValue =
      key === 'generator'
        ? cleanGenerator
        : optionNames.includes('project')
          ? cleanProject
          : cleanString;
    if (isSensitive(key)) {
      commandArguments[key] = SECRET_REPLACEMENT;
    } else if (typeof value === 'string') {
      const cleanedValue = cleanValue(value);
      commandArguments[key] = cleanedValue;
      commandInput = replaceArgs(commandInput, value, cleanedValue);
    } else if (Array.isArray(value)) {
      commandArguments[key] = value.map(cleanValue);
      for (const replacedValue of value) {
        const newValue = cleanValue(replacedValue);
        if (commandInput.includes(replacedValue)) {
          commandInput = commandInput.replaceAll(replacedValue, newValue);
        }
      }
    } else if (isPlainObject(value)) {
      commandArguments[key] = cleanObject(value, KEYS_TO_CLEAN);
    } else {
      commandArguments[key] = value;
    }
  }

  return { arguments: JSON.stringify(commandArguments), raw_input: commandInput };
}

// npm ships inside the Node.js installation, so its package.json gives the version without starting npm.
const NPM_PACKAGE_JSON =
  process.platform === 'win32'
    ? join(dirname(process.execPath), 'node_modules', 'npm', 'package.json')
    : join(dirname(process.execPath), '..', 'lib', 'node_modules', 'npm', 'package.json');

function getNpmVersion(): string {
  try {
    return JSON.parse(readFileSync(NPM_PACKAGE_JSON, 'utf8')).version;
  } catch {
    // A custom layout keeps npm elsewhere, so ask the npm on PATH.
  }
  try {
    return execSync('npm -v', { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  } catch {
    return 'unknown';
  }
}

export const cacheAnonymousId = (anonymousId: string): void => {
  const isCI = !!process.env.CI;
  if (isCI || !anonymousId) {
    return;
  }

  try {
    const anonymousIdFile = join(homedir(), REDOCLY_HOME_FOLDER, ANONYMOUS_ID_CACHE_FILE);
    mkdirSync(dirname(anonymousIdFile), { recursive: true });
    writeFileSync(anonymousIdFile, anonymousId);
  } catch (e) {
    // Do nothing
  }
};

export const getCachedAnonymousId = (): string | undefined => {
  const isCI = !!process.env.CI;
  if (isCI) {
    return;
  }

  try {
    const anonymousIdFile = join(homedir(), REDOCLY_HOME_FOLDER, ANONYMOUS_ID_CACHE_FILE);

    if (existsSync(anonymousIdFile)) {
      return readFileSync(anonymousIdFile).toString().trim();
    }

    // FIXME: remove this fallback later. Earlier versions kept the ID in the temporary folder, which the operating system cleans.
    const anonymousId = readFileSync(join(tmpdir(), ANONYMOUS_ID_CACHE_FILE)).toString().trim();
    if (!/^ann_[0-9A-Z]{26}$/.test(anonymousId)) {
      return;
    }
    cacheAnonymousId(anonymousId);

    return anonymousId;
  } catch (e) {
    return;
  }
};

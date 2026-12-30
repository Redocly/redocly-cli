import {
  detectSpec,
  doesYamlFileExist,
  isPlainObject,
  logger,
  getMajorSpecVersion,
  isGraphqlRef,
  isProtoRef,
  type Config,
  type CollectSpecData,
  type Exact,
  type NormalizedProblem,
  type Plugin,
  type SpecVersion,
  AbortFlowError,
  ConfigValidationError,
  HandledError,
} from '@redocly/openapi-core';
import type { Arguments } from 'yargs';

import { bundleTelemetry } from './commands/bundle.js';
import { loadAndCheckConfig } from './commands/check-config.js';
import { ejectGeneratorTelemetry } from './commands/eject-generator.js';
import { generateClientTelemetry } from './commands/generate-client/telemetry.js';
import { introspectMcpTelemetry } from './commands/introspect-mcp/telemetry.js';
import type { CommandArgv, VerifyConfigOptions } from './types.js';
import { printUnexpectedError, type ExitCode } from './utils/miscellaneous.js';
import { version } from './utils/package.js';
import {
  collectCriterionObjectTypes,
  collectSourceDescriptionTypes,
  collectXSecurityAuthTypes,
  isTelemetryEnabled,
  sendTelemetry,
} from './utils/telemetry.js';

export type CollectResults = (results: NormalizedProblem[]) => void;

export type CommandArgs<T extends CommandArgv> = {
  argv: T & VerifyConfigOptions;
  config: Config;
  version: string;
  collectSpecData?: CollectSpecData;
  collectResults?: CollectResults;
};

export function commandWrapper<T extends CommandArgv>(
  commandHandler?: (wrapperArgs: CommandArgs<T>) => Promise<unknown>,
  options: { plugins?: Plugin[] } = {}
) {
  return async (argv: Arguments<T>) => {
    const startedAt = performance.now();
    let code: ExitCode = 2;
    let specVersion: string = 'unknown';
    let specKeyword: string | undefined;
    let specFullVersion: string | undefined;
    let config: Config | undefined;
    const respectXSecurityAuthTypes = new Set<string>();
    const respectSourceDescriptionTypes = new Set<string>();
    const respectCriterionObjectTypes = new Set<string>();
    const collectSpecData: CollectSpecData = ({ parsed: document, source }) => {
      specVersion = 'unknown';
      specKeyword = undefined;
      specFullVersion = undefined;

      if (source?.absoluteRef && isGraphqlRef(source.absoluteRef)) {
        specVersion = 'graphql';
        return;
      }

      if (source?.absoluteRef && isProtoRef(source.absoluteRef)) {
        specVersion = 'grpc';
        return;
      }

      try {
        specVersion = detectSpec(document);
      } catch (err) {
        specVersion = 'unsupported';
      }

      if (!isPlainObject(document)) return;
      specKeyword = document?.openapi
        ? 'openapi'
        : document?.swagger
          ? 'swagger'
          : document?.asyncapi
            ? 'asyncapi'
            : document?.arazzo
              ? 'arazzo'
              : document?.overlay
                ? 'overlay'
                : undefined;
      if (specKeyword) {
        specFullVersion = document[specKeyword] as string;
      }

      if (getMajorSpecVersion(specVersion as SpecVersion) === 'arazzo1') {
        const collectors = [
          () => collectXSecurityAuthTypes(document, respectXSecurityAuthTypes),
          () => collectSourceDescriptionTypes(document, respectSourceDescriptionTypes),
          () => collectCriterionObjectTypes(document, respectCriterionObjectTypes),
        ];
        for (const collect of collectors) {
          try {
            collect();
          } catch (err) {
            // The description is not validated yet: a malformed one is for the command to report.
          }
        }
      }
    };
    const lintRulesWithErrors = new Set<string>();
    const lintRulesWithWarnings = new Set<string>();
    const lintRulesWithIgnoredProblems = new Set<string>();
    const collectResults: CollectResults = (results) => {
      for (const problem of results) {
        if (problem.ignored) {
          lintRulesWithIgnoredProblems.add(problem.ruleId);
        } else if (problem.severity === 'error') {
          lintRulesWithErrors.add(problem.ruleId);
        } else if (problem.severity === 'warn') {
          lintRulesWithWarnings.add(problem.ruleId);
        }
      }
    };

    try {
      // yargs gives an object for `--config.key value` and an array for a repeated `--config`.
      if (argv.config && (typeof argv.config !== 'string' || !doesYamlFileExist(argv.config))) {
        throw new HandledError('Provide a valid path to the configuration file.');
      }
      config = await loadAndCheckConfig(argv as Exact<T>, version, options.plugins);
      code = 1;
      if (typeof commandHandler === 'function') {
        await commandHandler({ argv, config, version, collectSpecData, collectResults });
      }
      code = 0;
    } catch (err) {
      if (err instanceof ConfigValidationError) {
        // The command handler found the configuration error and printed it.
        code = 2;
      } else if (err instanceof AbortFlowError) {
        // do nothing
      } else if (err instanceof HandledError) {
        logger.error(err.message + '\n\n');
      } else {
        printUnexpectedError(err);
      }
    } finally {
      if (isTelemetryEnabled(config)) {
        const executionTime = Math.round(performance.now() - startedAt);
        await sendTelemetry({
          config,
          argv,
          exit_code: code,
          execution_time: executionTime,
          spec_version: specVersion,
          spec_keyword: specKeyword,
          spec_full_version: specFullVersion,
          respect_x_security_auth_types: [...respectXSecurityAuthTypes],
          respect_source_description_types: [...respectSourceDescriptionTypes],
          respect_criterion_object_types: [...respectCriterionObjectTypes],
          lint_rules_with_errors: [...lintRulesWithErrors],
          lint_rules_with_warnings: [...lintRulesWithWarnings],
          lint_rules_with_ignored_problems: [...lintRulesWithIgnoredProblems],
          generate_client: generateClientTelemetry,
          eject_generator: ejectGeneratorTelemetry,
          bundle: bundleTelemetry,
          introspect_mcp: introspectMcpTelemetry,
        });
      }
      process.once('beforeExit', () => {
        // oxlint-disable-next-line oxlint-redocly-plugin/no-process-exit -- the exit code of a command is set here
        process.exit(code);
      });
    }
  };
}

#!/usr/bin/env node
import './utils/assert-node-version.js';

import {
  impacts,
  logger,
  type OutputFormat,
  type RuleSeverity,
  type ComponentNamesStrategy,
} from '@redocly/openapi-core';
import * as dotenv from 'dotenv';
import * as path from 'node:path';
import yargs, { type Arguments } from 'yargs';
import { hideBin } from 'yargs/helpers';

import type { BuildDocsArgv } from './commands/build-docs/types.js';
import type { DiffArgv, DiffFailOn, DiffOutputFormat } from './commands/diff/types.js';
import type { ReportFormat } from './commands/drift/engine/reporter.js';
import { type DriftArgv } from './commands/drift/index.js';
import type { FindingSeverity, MatchMode, TrafficFormat } from './commands/drift/types/index.js';
import {
  EJECTABLE,
  handleEjectGenerator,
  type EjectGeneratorCommandArgv,
} from './commands/eject-generator.js';
import type { EjectArgv } from './commands/eject.js';
import type { GenerateArazzoCommandArgv } from './commands/generate-arazzo/index.js';
import type { GenerateClientCommandArgv } from './commands/generate-client/types.js';
import { type GenerateSpecArgv } from './commands/generate-spec/index.js';
import type { IntrospectMcpCommandArgv } from './commands/introspect-mcp/index.js';
import { PRODUCT_PACKAGES, PRODUCT_PLANS } from './commands/preview-project/constants.js';
import { type ProxyArgv } from './commands/proxy/index.js';
import { type RecheckFormat } from './commands/recheck/types.js';
import type { RequestArgv } from './commands/request/index.js';
import type { RespectArgv } from './commands/respect/index.js';
import { validateMtlsCommandOption } from './commands/respect/mtls/validate-mtls-command-option.js';
import type { ScoreFormat } from './commands/score/types.js';
import type {
  ScorecardClassicArgv,
  ScorecardClassicOutputFormat,
} from './commands/scorecard-classic/types.js';
import { handleSkills, SKILLS_AGENTS, type SkillsArgv } from './commands/skills.js';
import { outputExtensions } from './types.js';
import { cacheLatestVersion, notify } from './utils/notifier.js';
import { version } from './utils/package.js';
import { setOptionAliases } from './utils/telemetry.js';
import { validateMountPath } from './utils/validate-mount-path.js';
import { validatePositiveNumber } from './utils/validate-positive-number.js';
import { commandWrapper } from './wrapper.js';

dotenv.config({ path: path.resolve(process.cwd(), './.env') });

cacheLatestVersion();

const cli = yargs(hideBin(process.argv));

// TODO: word wrapping is broken (https://github.com/yargs/yargs/issues/2112)
// eslint-disable-next-line @typescript-eslint/no-unused-expressions
cli
  .scriptName('redocly')
  .version(version)
  .option('version', { description: 'Show version number.', global: false })
  .help('help', 'Show help.')
  .parserConfiguration({ 'greedy-arrays': false, 'boolean-negation': false })
  .command(
    'stats <api>',
    'Show statistics for an API description.',
    (yargs) =>
      yargs
        .env('REDOCLY_CLI_STATS')
        .positional('api', { type: 'string', demandOption: true })
        .option({
          config: { description: 'Path to the config file.', type: 'string' },
          'lint-config': {
            description: 'Severity level for config file linting.',
            choices: ['warn', 'error', 'off'] as ReadonlyArray<RuleSeverity>,
            default: 'warn' as RuleSeverity,
          },
          format: {
            description: 'Use a specific output format.',
            choices: ['stylish', 'json', 'markdown'] as ReadonlyArray<OutputFormat>,
            default: 'stylish' as OutputFormat,
          },
        }),
    async (argv) => {
      const { handleStats } = await import('./commands/stats/index.js');
      commandWrapper(handleStats)(argv);
    }
  )
  .command(
    'inspect-node-types <api>',
    'Show the node types of an API description, for writing configurable rules and custom plugins [experimental].',
    (yargs) =>
      yargs
        .env('REDOCLY_CLI_INSPECT_NODE_TYPES')
        .positional('api', {
          description: 'API description file to inspect.',
          type: 'string',
          demandOption: true,
        })
        .option({
          config: { description: 'Path to the config file.', type: 'string' },
          'lint-config': {
            description: 'Severity level for config file linting.',
            choices: ['warn', 'error', 'off'] as ReadonlyArray<RuleSeverity>,
            default: 'warn' as RuleSeverity,
          },
          pointer: {
            description:
              'JSON pointer to a node, optionally prefixed with a file: `#/paths` or `schemas.yaml#/User`.',
            type: 'string',
            alias: 'p',
          },
          type: {
            description: 'List only the nodes of this type.',
            type: 'string',
          },
          summary: {
            description: 'List the node types used in the description, with counts.',
            type: 'boolean',
          },
          parents: {
            description:
              'Show the chain of node types leading to the node: down to the node with --pointer, or the distinct chains that reach the type with --type.',
            type: 'boolean',
          },
        })
        .conflicts({ pointer: ['type', 'summary'], type: ['summary'], summary: ['parents'] })
        .check((argv) => {
          if (argv.parents && !argv.pointer && !argv.type) {
            throw new Error('The --parents option requires --pointer or --type.');
          }
          return true;
        }),
    async (argv) => {
      const { handleInspectNodeTypes } = await import('./commands/inspect-node-types.js');
      commandWrapper(handleInspectNodeTypes)(argv);
    }
  )
  .command(
    'diff <base> <revision>',
    'Compare two API descriptions and rate every change by the semver bump it requires [experimental].',
    (yargs) =>
      yargs
        .env('REDOCLY_CLI_DIFF')
        .positional('base', { type: 'string', demandOption: true })
        .positional('revision', { type: 'string', demandOption: true })
        .option({
          config: { description: 'Path to the config file.', type: 'string' },
          'lint-config': {
            description: 'Severity level for config file linting.',
            choices: ['warn', 'error', 'off'] as ReadonlyArray<RuleSeverity>,
            default: 'warn' as RuleSeverity,
          },
          format: {
            description: 'Use a specific output format.',
            choices: [
              'stylish',
              'json',
              'markdown',
              'html',
              'github-actions',
              'next-version',
            ] as ReadonlyArray<DiffOutputFormat>,
            default: 'stylish' as const,
          },
          output: {
            description: 'Write the diff report to a file.',
            type: 'string',
            alias: 'o',
          },
          'fail-on': {
            description:
              'Exit with a non-zero code when changes of this impact or higher are found.',
            choices: [...impacts, 'none'] as ReadonlyArray<DiffFailOn>,
            default: 'major' as const,
          },
          'check-version': {
            description:
              'Fail when info.version was not bumped to match the impact of the changes.',
            type: 'boolean',
            default: false,
          },
          'skip-rule': {
            description: 'Ignore certain rules.',
            array: true,
            type: 'string',
          },
          extends: {
            description: 'Override extends configurations (defaults or config file settings).',
            requiresArg: true,
            array: true,
            type: 'string',
          },
        }),
    async (argv) => {
      const { handleDiff } = await import('./commands/diff/index.js');
      commandWrapper(handleDiff)(argv as Arguments<DiffArgv>);
    }
  )
  .command(
    'score <apis...>',
    'Score API descriptions for integration simplicity and agent readiness.',
    (yargs) =>
      yargs
        .env('REDOCLY_CLI_SCORE')
        .positional('apis', { array: true, type: 'string', demandOption: true })
        .option({
          config: { description: 'Path to the config file.', type: 'string' },
          'lint-config': {
            description: 'Severity level for config file linting.',
            choices: ['warn', 'error', 'off'] as ReadonlyArray<RuleSeverity>,
            default: 'warn' as RuleSeverity,
          },
          format: {
            description: 'Use a specific output format.',
            choices: ['stylish', 'json', 'ndjson'] as ReadonlyArray<ScoreFormat>,
            default: 'stylish' as ScoreFormat,
          },
          'operation-details': {
            description: 'Print per-operation metric details.',
            type: 'boolean' as const,
            default: false,
          },
          'debug-operation-id': {
            description: 'Print detailed schema breakdown for a specific operation.',
            type: 'string' as const,
          },
        }),
    async (argv) => {
      const { handleScore } = await import('./commands/score/index.js');
      commandWrapper(handleScore)(argv);
    }
  )
  .command(
    'split [api]',
    'Split an API description into a multi-file structure.',
    (yargs) =>
      yargs
        .env('REDOCLY_CLI_SPLIT')
        .positional('api', {
          description: 'API description file that you want to split',
          type: 'string',
        })
        .option({
          outDir: {
            description: 'Output directory where files will be saved.',
            required: true,
            type: 'string',
          },
          separator: {
            description: 'File path separator used while splitting.',
            required: false,
            type: 'string',
            default: '_',
          },
          'file-name-conflicts-severity': {
            description: 'Severity level for file name conflicts.',
            choices: ['warn', 'error', 'off'] as ReadonlyArray<RuleSeverity>,
            default: 'warn' as RuleSeverity,
          },
          config: {
            description: 'Path to the config file.',
            requiresArg: true,
            type: 'string',
          },
          'lint-config': {
            description: 'Severity level for config file linting.',
            choices: ['warn', 'error', 'off'] as ReadonlyArray<RuleSeverity>,
            default: 'warn' as RuleSeverity,
          },
        })
        .demandOption('api'),
    async (argv) => {
      const { handleSplit } = await import('./commands/split/index.js');
      commandWrapper(handleSplit)(argv);
    }
  )
  .command(
    'join [apis...]',
    'Join multiple API descriptions into one [experimental].',
    (yargs) =>
      yargs
        .env('REDOCLY_CLI_JOIN')
        .positional('apis', {
          array: true,
          type: 'string',
          demandOption: true,
        })
        .option({
          'prefix-tags-with-info-prop': {
            description: 'Prefix tags with property value from info object.',
            requiresArg: true,
            type: 'string',
          },
          'prefix-tags-with-filename': {
            description: 'Prefix tags with property value from file name.',
            type: 'boolean',
            default: false,
          },
          'prefix-components-with-info-prop': {
            description: 'Prefix components with property value from info object.',
            requiresArg: true,
            type: 'string',
          },
          'without-x-tag-groups': {
            description: 'Skip automated x-tagGroups creation',
            type: 'boolean',
          },
          output: {
            description: 'Output file.',
            alias: 'o',
            type: 'string',
          },
          config: {
            description: 'Path to the config file.',
            requiresArg: true,
            type: 'string',
          },
          'lint-config': {
            description: 'Severity level for config file linting.',
            choices: ['warn', 'error', 'off'] as ReadonlyArray<RuleSeverity>,
            default: 'warn' as RuleSeverity,
          },
        }),
    async (argv) => {
      const { handleJoin } = await import('./commands/join/index.js');
      commandWrapper(handleJoin)(argv);
    }
  )
  .command(
    'push-status [pushId]',
    false,
    (yargs) =>
      yargs
        .env('REDOCLY_CLI_PUSH_STATUS')
        .positional('pushId', {
          description: 'Push id.',
          type: 'string',
          demandOption: true,
        })
        .implies('max-execution-time', 'wait')
        .option({
          organization: {
            description: 'ID of the organization to push to.',
            type: 'string',
            alias: 'o',
            required: true,
          },
          project: {
            description: 'ID of the project to push to.',
            type: 'string',
            required: true,
            alias: 'p',
          },
          domain: { description: 'Specify a domain.', alias: 'd', type: 'string', required: false },
          wait: {
            description: 'Wait for build to finish.',
            type: 'boolean',
            default: false,
          },
          'max-execution-time': {
            description: 'Maximum execution time in seconds.',
            type: 'number',
          },
          'continue-on-deploy-failures': {
            description: 'Command does not fail even if the deployment fails.',
            type: 'boolean',
            default: false,
          },
          'lint-config': {
            description: 'Severity level for config file linting.',
            choices: ['warn', 'error', 'off'] as ReadonlyArray<RuleSeverity>,
            default: 'warn' as RuleSeverity,
          },
        }),
    async (argv) => {
      const { handlePushStatus } = await import('./commands/push-status.js');
      commandWrapper(handlePushStatus)(argv);
    }
  )
  .command(
    'push [files...]',
    'Push documents to the Redocly platform.',
    (yargs) =>
      yargs
        .env('REDOCLY_CLI_PUSH')
        .positional('files', {
          type: 'string',
          array: true,
          demandOption: true,
        })
        .option({
          branch: {
            description: 'Branch name to push to.',
            type: 'string',
            alias: 'b',
            required: true,
          },
          'lint-config': {
            description: 'Severity level for config file linting.',
            choices: ['warn', 'error', 'off'] as ReadonlyArray<RuleSeverity>,
            default: 'warn' as RuleSeverity,
          },
          organization: {
            description: 'ID of the organization to push to.',
            type: 'string',
            alias: 'o',
            required: true,
          },
          project: {
            description: 'ID of the project to push to.',
            type: 'string',
            alias: 'p',
            required: true,
          },
          'mount-path': {
            description: 'The path files should be pushed to.',
            type: 'string',
            alias: 'mp',
            required: true,
            coerce: validateMountPath,
          },
          author: {
            description: 'Author of the commit.',
            type: 'string',
            alias: 'a',
            required: true,
          },
          message: {
            description: 'Commit message.',
            type: 'string',
            alias: 'm',
            required: true,
          },
          'commit-sha': {
            description: 'Commit SHA.',
            type: 'string',
            alias: 'sha',
          },
          'commit-url': {
            description: 'Commit URL.',
            type: 'string',
            alias: 'url',
          },
          namespace: {
            description: 'Repository namespace.',
            type: 'string',
          },
          repository: {
            description: 'Repository name.',
            type: 'string',
          },
          'created-at': {
            description: 'Commit creation date.',
            type: 'string',
          },
          domain: { description: 'Specify a domain.', alias: 'd', type: 'string' },
          config: {
            description: 'Path to the config file.',
            requiresArg: true,
            type: 'string',
          },
          'default-branch': {
            type: 'string',
            default: 'main',
          },
          'max-execution-time': {
            description: 'Maximum execution time in seconds.',
            type: 'number',
          },
          'wait-for-deployment': {
            description: 'Wait for build to finish.',
            type: 'boolean',
            default: false,
          },
          replace: {
            description: 'Remove the files under the mount path that are not part of this push.',
            type: 'boolean',
            default: false,
          },
          verbose: {
            type: 'boolean',
            default: false,
          },
          'continue-on-deploy-failures': {
            description: 'Command does not fail even if the deployment fails.',
            type: 'boolean',
            default: false,
          },
        }),
    async (argv) => {
      const { handlePush } = await import('./commands/push.js');
      commandWrapper(handlePush)(argv);
    }
  )
  .command(
    'recheck [paths..]',
    'Lint Markdown prose and structure from the recheck block in redocly.yaml.',
    (yargs) =>
      yargs
        .env('REDOCLY_CLI_RECHECK')
        .positional('paths', {
          array: true,
          type: 'string',
          describe: 'Files or directories to lint. Default: the current directory.',
        })
        .option({
          config: { description: 'Path to the config file.', type: 'string' },
          'lint-config': {
            description: 'Severity level for config file linting.',
            choices: ['warn', 'error', 'off'] as ReadonlyArray<RuleSeverity>,
            default: 'warn' as RuleSeverity,
          },
          format: {
            description: 'Use a specific output format.',
            choices: ['table', 'json', 'sarif', 'github-actions'] as ReadonlyArray<RecheckFormat>,
            default: 'table' as RecheckFormat,
          },
          tags: { description: 'Run only rules with these tags.', array: true, type: 'string' },
          rule: { description: 'Run only these rules.', alias: 'r', array: true, type: 'string' },
          'skip-rule': { description: 'Skip these rules.', array: true, type: 'string' },
          stats: { description: 'Print rule statistics.', alias: 's', type: 'boolean' },
          fix: { description: 'Apply fixes to Markdown files.', alias: 'f', type: 'boolean' },
          'max-problems': {
            description: 'Maximum number of problems in the report.',
            type: 'number',
          },
          summary: {
            description: 'Print a run summary.',
            choices: ['json', 'text'] as ReadonlyArray<'json' | 'text'>,
            type: 'string',
          },
          'summary-path': { description: 'Write the summary to a file.', type: 'string' },
          readability: {
            description: 'Report readability scores instead of linting.',
            type: 'boolean',
          },
          'generate-baseline': {
            description: 'Write the baseline file from the current findings.',
            type: 'boolean',
          },
          'generate-markdoc-schema': {
            description: 'Generate a Markdoc tag schema from theme modules.',
            type: 'boolean',
          },
          from: {
            description: 'Module paths to read Markdoc tags from (with --generate-markdoc-schema).',
            array: true,
            type: 'string',
          },
          output: { description: 'Output file for the generated schema.', type: 'string' },
          check: {
            description: 'Fail if the generated schema differs from --output.',
            type: 'boolean',
          },
        }),
    async (argv) => {
      const { handleRecheck } = await import('./commands/recheck/index.js');
      const { recheckPresetsPlugin } = await import('@redocly/recheck/presets');
      commandWrapper(handleRecheck, { plugins: [recheckPresetsPlugin] })(argv);
    }
  )
  .command(
    'lint [apis...]',
    'Lint an API or Arazzo description.',
    (yargs) =>
      yargs
        .env('REDOCLY_CLI_LINT')
        .positional('apis', { array: true, type: 'string', demandOption: true })
        .option({
          format: {
            description: 'Use a specific output format.',
            choices: [
              'stylish',
              'codeframe',
              'json',
              'checkstyle',
              'codeclimate',
              'summary',
              'markdown',
              'github-actions',
              'junit',
            ] as ReadonlyArray<OutputFormat>,
            default: 'codeframe' as OutputFormat,
          },
          'max-problems': {
            requiresArg: true,
            description: 'Reduce output to a maximum of N problems.',
            type: 'number',
            default: 100,
          },
          'generate-ignore-file': {
            description: 'Generate an ignore file.',
            type: 'boolean',
          },
          'skip-rule': {
            description: 'Ignore certain rules.',
            array: true,
            type: 'string',
          },
          'skip-preprocessor': {
            description: 'Ignore certain preprocessors.',
            array: true,
            type: 'string',
          },
          'lint-config': {
            description: 'Severity level for config file linting.',
            choices: ['warn', 'error', 'off'] as ReadonlyArray<RuleSeverity>,
            default: 'warn' as RuleSeverity,
          },
          config: {
            description: 'Path to the config file.',
            requiresArg: true,
            type: 'string',
          },
          extends: {
            description: 'Override extends configurations (defaults or config file settings).',
            requiresArg: true,
            array: true,
            type: 'string',
          },
        }),
    async (argv) => {
      const { handleLint } = await import('./commands/lint.js');
      commandWrapper(handleLint)(argv);
    }
  )
  .command(
    'bundle [apis...]',
    'Bundle a multi-file API description to a single file.',
    (yargs) =>
      yargs
        .env('REDOCLY_CLI_BUNDLE')
        .positional('apis', { array: true, type: 'string', demandOption: true })
        .options({
          output: {
            type: 'string',
            description: 'Output file or folder for inline APIs.',
            alias: 'o',
          },
          ext: {
            description: 'Bundle file extension.',
            requiresArg: true,
            choices: outputExtensions,
          },
          'skip-preprocessor': {
            description: 'Ignore certain preprocessors.',
            array: true,
            type: 'string',
          },
          'skip-decorator': {
            description: 'Ignore certain decorators.',
            array: true,
            type: 'string',
          },
          overlay: {
            description: 'Overlay file to apply. Repeat to apply several, in order.',
            array: true,
            type: 'string',
            requiresArg: true,
          },
          dereferenced: {
            alias: 'd',
            type: 'boolean',
            description: 'Produce a fully dereferenced bundle.',
          },
          force: {
            alias: 'f',
            type: 'boolean',
            description: 'Produce bundle output even when errors occur.',
          },
          config: {
            description: 'Path to the config file.',
            type: 'string',
          },
          metafile: {
            description: 'Produce metadata about the bundle',
            type: 'string',
          },
          extends: {
            description: 'Override extends configurations (defaults or config file settings).',
            requiresArg: true,
            array: true,
            type: 'string',
            hidden: true,
          },
          'remove-unused-components': {
            description: 'Remove unused components.',
            type: 'boolean',
            default: false,
          },
          'keep-url-references': {
            description: 'Keep absolute url references.',
            type: 'boolean',
            alias: 'k',
          },
          'lint-config': {
            description: 'Severity level for config file linting.',
            choices: ['warn', 'error', 'off'] as ReadonlyArray<RuleSeverity>,
            default: 'warn' as RuleSeverity,
          },
          'component-renaming-conflicts-severity': {
            description:
              'Whether to show warnings or fail on renaming conflicts (defaults to warn).',
            choices: ['warn', 'error', 'off'] as ReadonlyArray<RuleSeverity>,
          },
          'component-names-strategy': {
            description:
              "How to name inlined Schema components: 'basename' (default) or 'title' (from each schema's `title`).",
            choices: ['basename', 'title'] as ReadonlyArray<ComponentNamesStrategy>,
            default: 'basename' as ComponentNamesStrategy,
          },
        })
        .check((argv) => {
          if (argv.output && (!argv.apis || argv.apis.length === 0)) {
            throw new Error('At least one inline API must be specified when using --output.');
          }
          return true;
        }),
    async (argv) => {
      const { handleBundle } = await import('./commands/bundle.js');
      commandWrapper(handleBundle)(argv);
    }
  )
  .command(
    'check-config',
    'Lint the Redocly configuration file.',
    async (yargs) =>
      yargs.env('REDOCLY_CLI_CHECK_CONFIG').option({
        config: {
          description: 'Path to the config file.',
          type: 'string',
        },
        'lint-config': {
          description: 'Severity level for config file linting.',
          choices: ['warn', 'error'] as ReadonlyArray<RuleSeverity>,
          default: 'error' as RuleSeverity,
        },
      }),
    (argv) => {
      commandWrapper()(argv);
    }
  )
  .command(
    'login',
    'Log in to Redocly.',
    async (yargs) =>
      yargs.env('REDOCLY_CLI_LOGIN').options({
        residency: {
          description: 'Residency of the application. Defaults to `us`.',
          alias: ['r'],
          type: 'string',
        },
        config: {
          description: 'Path to the config file.',
          requiresArg: true,
          type: 'string',
        },
        verbose: {
          alias: 'v',
          describe: 'Apply verbose mode.',
          type: 'boolean',
        },
      }),
    async (argv) => {
      const { handleLogin } = await import('./commands/login.js');
      commandWrapper(handleLogin)(argv);
    }
  )
  .command(
    'logout',
    'Clear your stored credentials.',
    (yargs) => yargs,
    async (argv) => {
      const { handleLogout } = await import('./commands/logout.js');
      commandWrapper(handleLogout)(argv);
    }
  )
  .command('project', '[early access] Work with a Redocly-hosted project.', (yargs) =>
    yargs
      .env('REDOCLY_CLI_PROJECT')
      .command(
        'clone <project> [directory]',
        'Clone a Redocly-hosted project as a Git repository.',
        (yargs) =>
          yargs
            .positional('project', {
              description: 'Organization and project slugs or IDs, as `<organization>/<project>`.',
              type: 'string',
              demandOption: true,
            })
            .positional('directory', {
              description: 'Directory to clone into. Defaults to the project.',
              type: 'string',
            })
            .options({
              residency: {
                description: 'Residency of the application. Defaults to `us`.',
                alias: ['r'],
                type: 'string',
              },
              config: {
                description: 'Path to the config file.',
                requiresArg: true,
                type: 'string',
              },
            }),
        async (argv) => {
          const { handleProjectClone } = await import('./commands/project/index.js');
          commandWrapper(handleProjectClone)(argv);
        }
      )
      .command(
        'publish [path]',
        false,
        (yargs) =>
          yargs
            .positional('path', {
              description:
                'Docs folder, API description file or API alias to publish. Defaults to the current folder.',
              type: 'string',
            })
            .options({
              prod: {
                description: 'Publish to production.',
                type: 'boolean',
              },
              project: {
                description: 'Project to publish to, as `<organization>/<project>`.',
                type: 'string',
              },
              new: {
                description: 'Create a new project and link the folder to it.',
                type: 'boolean',
              },
              org: {
                description: 'Slug of the organization for the project that `--new` creates.',
                type: 'string',
              },
              wait: {
                description: 'Wait until the site is live or the build fails.',
                type: 'boolean',
              },
              format: {
                description: 'Use a specific output format.',
                choices: ['stylish', 'json'] as const,
                default: 'stylish' as const,
              },
            }),
        async (argv) => {
          const { handleProjectPublish } = await import('./commands/project/publish.js');
          commandWrapper(handleProjectPublish)(argv);
        }
      )
      .command(
        'status [path]',
        false,
        (yargs) =>
          yargs
            .positional('path', {
              description:
                'Docs folder, API description file or API alias. Defaults to the current folder.',
              type: 'string',
            })
            .options({
              project: {
                description: 'Project, as `<organization>/<project>`.',
                type: 'string',
              },
              format: {
                description: 'Use a specific output format.',
                choices: ['stylish', 'json'] as const,
                default: 'stylish' as const,
              },
            }),
        async (argv) => {
          const { handleProjectStatus } = await import('./commands/project/status.js');
          commandWrapper(handleProjectStatus)(argv);
        }
      )
      .command('pr', 'Work with the pull requests of a cloned project.', (yargs) =>
        yargs
          .command(
            'create',
            'Open a pull request in the Redocly platform for the current branch.',
            (yargs) =>
              yargs.options({
                title: {
                  description: 'Pull request title. Defaults to the subject of the last commit.',
                  alias: ['t'],
                  type: 'string',
                },
                body: {
                  description: 'Pull request body.',
                  alias: ['b'],
                  type: 'string',
                },
                'body-file': {
                  description: 'Read the body from a file. Use `-` to read from standard input.',
                  alias: ['F'],
                  type: 'string',
                  conflicts: 'body',
                },
                base: {
                  description: "Branch to merge into. Defaults to the project's default branch.",
                  alias: ['B'],
                  type: 'string',
                },
                draft: {
                  description: 'Open the pull request as a draft.',
                  alias: ['d'],
                  type: 'boolean',
                },
                config: {
                  description: 'Path to the config file.',
                  requiresArg: true,
                  type: 'string',
                },
              }),
            async (argv) => {
              const { handleProjectPrCreate } = await import('./commands/project/pr.js');
              commandWrapper(handleProjectPrCreate)(argv);
            }
          )
          .command(
            'status',
            'Show the state, review, checks, and preview URL of the pull request for the current branch.',
            (yargs) =>
              yargs.options({
                config: {
                  description: 'Path to the config file.',
                  requiresArg: true,
                  type: 'string',
                },
              }),
            async (argv) => {
              const { handleProjectPrStatus } = await import('./commands/project/pr.js');
              commandWrapper(handleProjectPrStatus)(argv);
            }
          )
          .demandCommand(1, 'Specify a pr subcommand: create or status.')
      )
      .command(
        'git-credentials <operation>',
        false,
        (yargs) =>
          yargs.positional('operation', {
            description: 'Credential helper operation: get, store, or erase.',
            type: 'string',
            demandOption: true,
          }),
        async (argv) => {
          const { handleProjectGitCredentials } =
            await import('./commands/project/git-credentials.js');
          logger.output(
            await handleProjectGitCredentials({
              operation: argv.operation,
              input: process.stdin,
              version,
            })
          );
        }
      )
      .demandCommand(1, 'Specify a project subcommand: clone or pr.')
  )
  .command(
    'preview',
    'Preview Redocly project.',
    (yargs) =>
      yargs.env('REDOCLY_CLI_PREVIEW').options({
        product: {
          type: 'string',
          choices: Object.keys(PRODUCT_PACKAGES),
          hidden: true,
          deprecated:
            'the preview reads the package from package.json, @redocly/framework by default.',
        },
        plan: {
          type: 'string',
          choices: PRODUCT_PLANS,
          default: 'enterprise',
          description: 'Plan whose features the preview enables: pro, scale or enterprise.',
        },
        port: {
          alias: 'p',
          type: 'number',
          description: 'Preview port.',
          default: 4000,
          coerce: validatePositiveNumber('port', true),
        },
        'project-dir': {
          alias: ['d', 'source-dir'],
          type: 'string',
          description:
            'Specifies the project content directory. The default value is the directory where the command is executed.',
          default: '.',
        },
        'lint-config': {
          description: 'Severity level for config file linting.',
          choices: ['warn', 'error', 'off'] as ReadonlyArray<RuleSeverity>,
          default: 'warn' as RuleSeverity,
        },
      }),
    async (argv) => {
      if (process.argv.some((arg) => arg.startsWith('--source-dir'))) {
        logger.error(
          'Option --source-dir is deprecated and will be removed soon. Use --project-dir instead.\n'
        );
      }
      const { previewProject } = await import('./commands/preview-project/index.js');
      commandWrapper(previewProject)(argv);
    }
  )
  .command(
    'build-docs <api>',
    'Produce API documentation as an HTML file',
    (yargs) =>
      yargs
        .positional('api', { type: 'string', demandOption: true })
        .options({
          o: {
            describe: 'Output destination file.',
            alias: 'output',
            type: 'string',
            default: 'redoc-static.html',
          },
          title: {
            describe: 'Page title.',
            type: 'string',
          },
          t: {
            alias: 'template',
            describe:
              'Path to handlebars page template, see https://github.com/Redocly/redocly-cli/blob/main/packages/cli/src/commands/build-docs/template.hbs for the example.',
            type: 'string',
          },
          templateOptions: {
            describe:
              'Additional options to pass to the template. Use dot notation, e.g. templateOptions.metaDescription',
          },
          openapi: {
            describe: 'Redoc configuration. Use dot notation, e.g. openapi.hideDownloadButtons',
          },
          asyncapi: {
            describe: 'Redoc configuration. Use dot notation, e.g. asyncapi.jsonSamplesDepth',
          },
          graphql: {
            describe: 'Redoc configuration. Use dot notation, e.g. graphql.showBuiltInScalars',
          },
          grpc: {
            describe: 'Redoc configuration. Use dot notation, e.g. grpc.importPaths',
          },
          inlineBundle: {
            describe:
              'Embed the Redoc scripts into the output file instead of loading them from the Redocly CDN.',
            type: 'boolean',
            default: false,
          },
          config: {
            describe: 'Path to the config file.',
            type: 'string',
          },
          'lint-config': {
            description: 'Severity level for config file linting.',
            choices: ['warn', 'error', 'off'] as ReadonlyArray<RuleSeverity>,
            default: 'warn' as RuleSeverity,
          },
          // Remove these options and the check below in the first release after January 31, 2027.
          theme: { hidden: true },
          disableGoogleFont: { hidden: true, type: 'boolean' },
        })
        .check((argv) => {
          if (argv.theme !== undefined) {
            throw new Error(
              'The --theme.openapi option was removed. Pass Redoc options with --openapi instead: https://redocly.com/docs/cli/guides/migrate-to-v2#changes-in-the-build-docs-command'
            );
          }
          if (argv.disableGoogleFont !== undefined) {
            throw new Error(
              'The --disableGoogleFont option was removed because the page no longer loads Google Fonts. Remove the option from your command.'
            );
          }
          return true;
        }),
    async (argv) => {
      const { handlerBuildCommand } = await import('./commands/build-docs/index.js');
      commandWrapper(handlerBuildCommand)(argv as Arguments<BuildDocsArgv>);
    }
  )
  .command(
    'translate <locale>',
    'Creates or updates translations.yaml files and fills them with missing built-in translations and translations from the redocly.yaml and sidebars.yaml files.',
    (yargs) =>
      yargs
        .env('REDOCLY_CLI_TRANSLATE')
        .positional('locale', {
          description:
            'Locale code to generate translations for, or `all` for all current project locales.',
          type: 'string',
          demandOption: true,
        })
        .options({
          'project-dir': {
            alias: 'd',
            type: 'string',
            description:
              'Specifies the project content directory. The default value is the directory where the command is executed.',
            default: '.',
          },
          'lint-config': {
            description: 'Severity level for config file linting.',
            choices: ['warn', 'error', 'off'] as ReadonlyArray<RuleSeverity>,
            default: 'warn' as RuleSeverity,
          },
        }),
    async (argv) => {
      const { handleTranslations } = await import('./commands/translations.js');
      commandWrapper(handleTranslations)(argv);
    }
  )
  .command(
    'eject <type> [path]',
    'Helper function to eject project elements for customization.',
    (yargs) =>
      yargs
        .env('REDOCLY_CLI_EJECT')
        .positional('type', {
          description:
            'Specifies what type of project element to eject. Currently this value must be `component`.',
          demandOption: true,
          choices: ['component'],
        })
        .positional('path', {
          description: 'Filepath to a component or filepath with glob pattern.',
          type: 'string',
        })
        .options({
          'project-dir': {
            alias: 'd',
            type: 'string',
            description:
              'Specifies the project content directory. The default value is the directory where the command is executed.',
            default: '.',
          },
          force: {
            alias: 'f',
            type: 'boolean',
            description:
              'Skips the "overwrite existing" confirmation when ejecting a component that is already ejected in the destination.',
          },
          'lint-config': {
            description: 'Severity level for config file linting.',
            choices: ['warn', 'error', 'off'] as ReadonlyArray<RuleSeverity>,
            default: 'warn' as RuleSeverity,
          },
        }),
    async (argv) => {
      const { handleEject } = await import('./commands/eject.js');
      commandWrapper(handleEject)(argv as Arguments<EjectArgv>);
    }
  )
  .command(
    'respect [files...]',
    'Run Arazzo tests.',
    (yargs) => {
      return yargs
        .env('REDOCLY_CLI_RESPECT')
        .positional('files', {
          describe: 'Test files or glob pattern.',
          type: 'string',
          array: true,
          default: [],
        })
        .options({
          input: {
            alias: 'i',
            describe: 'Input parameters.',
            type: 'string',
          },
          server: {
            alias: 'S',
            describe: 'Server parameters.',
            type: 'string',
          },
          workflow: {
            alias: 'w',
            describe: 'Workflow name.',
            type: 'string',
            array: true,
          },
          skip: {
            alias: 's',
            describe: 'Workflow to skip.',
            type: 'string',
            array: true,
          },
          verbose: {
            alias: 'v',
            describe: 'Apply verbose mode.',
            type: 'boolean',
          },
          'har-output': {
            describe: 'Har file output name.',
            type: 'string',
            alias: 'H',
          },
          'json-output': {
            describe: 'JSON file output name.',
            type: 'string',
            alias: 'J',
          },
          mtls: {
            describe:
              'Per-domain mutual TLS certificates configuration as JSON. Format: {"<domain>": {"clientCert": "<path>", "clientKey": "<path>", "caCert": "<path>"}}',
            type: 'string',
            array: true,
            coerce: validateMtlsCommandOption,
          },
          severity: {
            describe: 'Severity of the check.',
            type: 'string',
          },
          'max-steps': {
            describe: 'Maximum number of steps to run (default: 2000).',
            type: 'number',
            default: 2000,
            coerce: validatePositiveNumber('max-steps', true),
          },
          'max-fetch-timeout': {
            describe:
              'Maximum time to wait for API response per request in milliseconds (default: 40 seconds).',
            type: 'number',
            default: 40_000,
            coerce: validatePositiveNumber('max-fetch-timeout', false),
          },
          'execution-timeout': {
            describe:
              'Maximum time to wait for the Respect execution in milliseconds (default: 1 hour).',
            type: 'number',
            default: 3_600_000,
            coerce: validatePositiveNumber('execution-timeout', false),
          },
          'no-secrets-masking': {
            describe: 'Do not mask secrets in the output.',
            type: 'boolean',
            default: false,
          },
          coverage: {
            describe:
              'Show how much of the OpenAPI source descriptions the executed steps covered. With --verbose, show the coverage of every operation and what is not covered in it [experimental].',
            type: 'boolean',
            default: false,
          },
          'allow-additional-properties': {
            describe:
              'Accept response properties that the schema does not describe in the schema check.',
            type: 'boolean',
            default: false,
          },
        });
    },
    async (argv) => {
      const { handleRespect } = await import('./commands/respect/index.js');
      commandWrapper(handleRespect)(argv as Arguments<RespectArgv>);
    }
  )
  .command(
    'generate-arazzo <descriptionPath>',
    'Auto-generate arazzo description file from an API description.',
    (yargs) => {
      return yargs
        .env('REDOCLY_CLI_GENERATE_ARAZZO')
        .positional('descriptionPath', {
          describe: 'Description file path.',
          type: 'string',
        })
        .options({
          'output-file': {
            alias: 'o',
            describe: 'Output File name.',
            type: 'string',
            requiresArg: true,
          },
          'with-ai': {
            describe:
              'Redesign the generated workflows with an AI provider, using the OpenAPI description as context.',
            type: 'boolean',
            default: false,
          },
          'ai-provider': {
            describe:
              'AI provider used with --with-ai; runs the "claude", "codex", or "cursor" CLI in non-interactive mode.',
            choices: ['claude', 'codex', 'cursor'] as ReadonlyArray<
              GenerateArazzoCommandArgv['ai-provider']
            >,
            default: 'claude' as GenerateArazzoCommandArgv['ai-provider'],
          },
          'ai-model': {
            describe:
              'Model passed to the selected AI provider (provider-specific default applies).',
            type: 'string',
          },
          'ai-concurrency': {
            describe:
              'Number of workflows designed in parallel with --with-ai for large descriptions.',
            type: 'number',
            default: 4,
            coerce: validatePositiveNumber('ai-concurrency', true),
          },
          'max-workflows': {
            describe: 'Most workflows the AI may design with --with-ai.',
            type: 'number',
            default: 10,
            coerce: validatePositiveNumber('max-workflows', true),
          },
        });
    },
    async (argv) => {
      const { handleGenerateArazzo } = await import('./commands/generate-arazzo/index.js');
      commandWrapper(handleGenerateArazzo)(argv as Arguments<GenerateArazzoCommandArgv>);
    }
  )
  .command(
    'generate-client [api]',
    'Generate a TypeScript client from an OpenAPI description [experimental].',
    (yargs) => {
      return yargs
        .env('REDOCLY_CLI_GENERATE_CLIENT')
        .positional('api', {
          describe: 'OpenAPI description file path (or alias from redocly.yaml `apis:`).',
          type: 'string',
        })
        .options({
          output: {
            alias: 'o',
            describe:
              'Output file path for the generated client. Must end in .ts for every generator.',
            type: 'string',
            requiresArg: true,
          },
          'server-url': {
            describe:
              'Override the server URL inlined into the generated runtime. Defaults to `servers[0].url`.',
            type: 'string',
            requiresArg: true,
          },
          'output-mode': {
            describe:
              'How the client is split across files: `single` (default, one file) or `split` (schema types and guards in a sibling `<name>.schemas.ts` the entry re-exports).',
            choices: ['single', 'split'] as const,
            requiresArg: true,
          },
          runtime: {
            describe:
              "Runtime distribution: 'inline' (default) embeds the runtime in the generated file; 'module' writes it as real files in a runtime/ folder beside the client.",
            choices: ['inline', 'module'] as const,
            requiresArg: true,
          },
          docs: {
            description:
              'Also write reference documentation for what this run generates: one Markdown page per selected generator that documents itself (the CLI, and each SDK).',
            type: 'boolean',
          },
          'go-package': {
            description:
              "Package clause of the `go` generator's output (a valid Go package name). Defaults to `client`.",
            type: 'string',
            requiresArg: true,
          },
          'import-ext': {
            describe:
              "Extension in generated relative imports: 'js' (default) suits tsc and bundlers; 'ts' suits runtimes that resolve specifiers literally, like Node's built-in type stripping (node client.ts).",
            choices: ['js', 'ts'] as const,
            requiresArg: true,
          },
          setup: {
            describe:
              'Path to a publisher setup module (a file default-exporting { config, middleware }) that gets included into the generated client — pre-configure defaults such as the server URL, retries, headers, and middleware, so a published SDK ships with them built in. Works across all output modes.',
            type: 'string',
            requiresArg: true,
          },
          'args-style': {
            describe:
              'How operation inputs are passed: `flat` (default) spreads path params as positional arguments followed by `params`/`body`/`headers`; `grouped` bundles every input into a single `args` object (the per-call request `init` stays a separate trailing argument).',
            choices: ['flat', 'grouped'] as const,
            requiresArg: true,
          },
          'error-mode': {
            describe:
              "Error handling: 'throw' (default) throws ApiError on non-2xx; 'result' returns { data, error, response }.",
            choices: ['throw', 'result'] as const,
            requiresArg: true,
          },
          'date-type': {
            describe:
              "How `date-time`/`date` string fields are typed: 'string' (default) keeps the ISO wire shape; 'Date' emits a `Date` (pair with --generator transformers so the runtime value matches).",
            choices: ['string', 'Date'] as const,
            requiresArg: true,
          },
          'mock-data': {
            describe:
              "How the `mock` generator produces data: 'static' (default) inlines deterministic literals (zero-dep); 'faker' emits @faker-js/faker calls for realistic data (install @faker-js/faker as a dev dependency).",
            choices: ['static', 'faker'] as const,
            requiresArg: true,
          },
          'mock-seed': {
            describe:
              'Seed for faker-mode mocks: emits a top-level `faker.seed(<n>)` so generated data is reproducible across runs. Ignored in static mode.',
            type: 'number',
            requiresArg: true,
          },
          generator: {
            describe:
              'Generator to run; repeat the flag to run several (default: typescript). Built-in: typescript, zod, tanstack-query, tanstack-query-vue, tanstack-query-svelte, tanstack-query-solid, swr, mock, transformers, cli, python, go, php, java — or a path/package specifier for a custom generator. What each one emits is in the "Use the generated client" guide. Example: --generator typescript --generator zod',
            type: 'string',
            array: true,
            requiresArg: true,
          },
          config: {
            describe: 'Path to the config file.',
            type: 'string',
            requiresArg: true,
          },
          'lint-config': {
            description: 'Severity level for config file linting.',
            choices: ['warn', 'error', 'off'] as ReadonlyArray<RuleSeverity>,
            default: 'warn' as RuleSeverity,
          },
          report: {
            describe:
              'Path of a JSON file to write with the warnings of the run and the operations of each API.',
            type: 'string',
            requiresArg: true,
          },
        });
    },
    async (argv) => {
      const { handleGenerateClient } = await import('./commands/generate-client/index.js');
      commandWrapper(handleGenerateClient)(argv as Arguments<GenerateClientCommandArgv>);
    }
  )
  .command(
    'eject-generator [generator]',
    'Vendor a built-in client generator into your repo as an editable file [experimental].',
    (yargs) =>
      yargs
        .positional('generator', {
          describe: `Built-in generator to eject (${[...EJECTABLE].join(', ')}).`,
          type: 'string',
        })
        .options({
          config: { description: 'Path to the config file.', type: 'string' },
          dir: {
            describe: 'Directory to eject into (default: ./generators).',
            type: 'string',
            requiresArg: true,
          },
          force: {
            describe: 'Overwrite an existing ejected file (discards local edits).',
            type: 'boolean',
            default: false,
          },
          update: {
            describe:
              'Three-way merge a newer generator version into your customized copy (pristine × new × yours).',
            type: 'boolean',
            default: false,
          },
        }),
    async (argv) => {
      commandWrapper(handleEjectGenerator)(argv as Arguments<EjectGeneratorCommandArgv>);
    }
  )
  .command(
    'skills',
    'Install the Redocly agent skills for AI coding agents.',
    (yargs) =>
      yargs.options({
        agent: {
          description: 'Agents to install the skills for. Default: detected agents.',
          type: 'array',
          string: true,
          choices: SKILLS_AGENTS,
        },
        global: {
          description: 'Install in your home folder instead of the current project.',
          type: 'boolean',
          default: false,
        },
        list: {
          description: 'List the skills without installing them.',
          type: 'boolean',
          default: false,
        },
        'cli-only': {
          description: 'Install only the Redocly CLI skills, without a network request.',
          type: 'boolean',
          default: false,
        },
      }),
    async (argv) => {
      commandWrapper(handleSkills)(argv as Arguments<SkillsArgv>);
    }
  )
  .command(
    'generate-spec <traffic>',
    'Infer an OpenAPI description from recorded HTTP traffic, optionally refined with AI [experimental].',
    (yargs) =>
      yargs
        .env('REDOCLY_CLI_GENERATE_SPEC')
        .positional('traffic', {
          describe: 'Path to a traffic log file or folder (HAR, Kong, Nginx/Apache JSON, NDJSON).',
          type: 'string',
        })
        .option({
          type: {
            describe: 'Target API description type.',
            choices: ['openapi'] as const,
            default: 'openapi' as const,
          },
          'openapi-version': {
            describe: 'OpenAPI version of the generated description.',
            type: 'string',
            choices: ['3.1', '3.2'] as ReadonlyArray<GenerateSpecArgv['openapi-version']>,
            default: '3.2' as GenerateSpecArgv['openapi-version'],
          },
          'traffic-format': {
            describe: 'Traffic input format.',
            choices: [
              'auto',
              'har',
              'kong',
              'nginx-json',
              'apache-json',
              'ndjson',
            ] as ReadonlyArray<TrafficFormat>,
            default: 'auto' as TrafficFormat,
          },
          server: {
            describe:
              'Server URL the traffic was captured against: only requests under it are considered, the rest of their URL becomes the API path, and it becomes the servers URL of the generated description.',
            type: 'string',
          },
          title: {
            describe: 'Title for the generated API description.',
            type: 'string',
          },
          'with-ai': {
            describe:
              'Refine the inferred description with an AI provider to narrow the hypothesis.',
            type: 'boolean',
            default: false,
          },
          'ai-provider': {
            describe:
              'AI provider used with --with-ai; runs the "claude", "codex", or "cursor" CLI in non-interactive mode.',
            choices: ['claude', 'codex', 'cursor'] as ReadonlyArray<
              GenerateSpecArgv['ai-provider']
            >,
            default: 'claude' as GenerateSpecArgv['ai-provider'],
          },
          'ai-model': {
            describe:
              'Model passed to the selected AI provider (provider-specific default applies).',
            type: 'string',
          },
          'ai-concurrency': {
            describe: 'Number of operations refined in parallel with --with-ai.',
            type: 'number',
            default: 4,
            coerce: validatePositiveNumber('ai-concurrency', true),
          },
          output: {
            alias: 'o',
            describe: 'Write the generated description to this file instead of stdout.',
            type: 'string',
          },
          config: { describe: 'Path to the config file.', type: 'string' },
        }),
    async (argv) => {
      const { handleGenerateSpec } = await import('./commands/generate-spec/index.js');
      commandWrapper(handleGenerateSpec)(argv as Arguments<GenerateSpecArgv>);
    }
  )
  .command(
    'introspect-mcp [server-url]',
    'Introspect a running MCP server and record its capabilities in the x-mcp extension of an OpenAPI description [experimental].',
    (yargs) =>
      yargs
        .env('REDOCLY_CLI_INTROSPECT_MCP')
        .positional('server-url', {
          describe:
            'URL of the MCP server (Streamable HTTP, with a fallback to the legacy HTTP+SSE transport). Alternative to --command.',
          type: 'string',
        })
        .option({
          command: {
            describe:
              'Command that starts a local MCP server to introspect over stdio, for example "npx -y my-mcp-server". Quote arguments that contain spaces. Alternative to a server URL.',
            type: 'string',
            requiresArg: true,
          },
          output: {
            alias: 'o',
            describe: 'OpenAPI description file to create or update.',
            type: 'string',
            default: 'openapi.yaml',
          },
          header: {
            alias: 'H',
            describe:
              'Header sent with every request to the MCP server, in "Name: value" format. Repeat the option for multiple headers.',
            array: true,
            type: 'string',
          },
          check: {
            describe:
              'Verify the description is up to date with the MCP server instead of writing: report the differences and exit with an error when it is not.',
            type: 'boolean',
            default: false,
          },
          config: { describe: 'Path to the config file.', type: 'string' },
        })
        .check((argv) => {
          if (Boolean(argv['server-url']) === Boolean(argv.command)) {
            throw new Error('Provide either an MCP server URL or --command, not both.');
          }
          if (argv.command && argv.header) {
            throw new Error('The --header option only applies to an MCP server URL.');
          }
          return true;
        }),
    async (argv) => {
      const { handleIntrospectMcp } = await import('./commands/introspect-mcp/index.js');
      commandWrapper(handleIntrospectMcp)(argv as Arguments<IntrospectMcpCommandArgv>);
    }
  )
  .command(
    'request <api> [operation]',
    'Send a request to one operation of an API description [experimental].',
    (yargs) =>
      yargs
        // The options of an operation come from the description, so yargs cannot know them.
        .strict(false)
        .positional('api', {
          describe: 'API description file, URL, or an alias from the config file.',
          type: 'string',
          demandOption: true,
        })
        .positional('operation', { describe: 'operationId of the operation.', type: 'string' })
        .option({
          list: { describe: 'List the operations, one JSON object per line.', type: 'boolean' },
          describe: {
            describe: 'Print the usage and the description of the operation.',
            type: 'boolean',
          },
          header: {
            alias: 'H',
            describe:
              'Header of the request, in "Name: value" format. Repeat the option for multiple headers.',
            array: true,
            type: 'string',
          },
          'allow-write': {
            describe: 'Send requests other than GET, HEAD, and OPTIONS.',
            type: 'boolean',
          },
          'dry-run': { describe: 'Print the request without sending it.', type: 'boolean' },
          json: {
            describe: 'JSON request body: the text, @file, or @- for stdin.',
            type: 'string',
          },
          'server-url': { describe: 'Replace the server URL of the description.', type: 'string' },
          config: {
            describe: 'Path to the config file.',
            type: 'string',
          },
        }),
    async (argv) => {
      const { getOperationArgs, handleRequest } = await import('./commands/request/index.js');
      // Only these go on: telemetry must not get the values of the operation.
      const requestArgv: Arguments<RequestArgv> = {
        _: argv._.slice(0, 1),
        $0: argv.$0,
        api: argv.api,
        config: argv.config,
        ...(argv.header && { header: argv.header }),
        operationArgs: getOperationArgs(hideBin(process.argv), argv.api),
      };
      commandWrapper(handleRequest)(requestArgv);
    }
  )
  .command(
    'scorecard-classic <api>',
    'Run quality scorecards with multiple rule levels to validate and maintain API description standards.',
    (yargs) => {
      return yargs.positional('api', { type: 'string', demandOption: true }).option({
        config: {
          describe: 'Path to the config file.',
          type: 'string',
        },
        'project-url': {
          describe: 'URL to the project scorecard configuration.',
          type: 'string',
        },
        format: {
          description: 'Use a specific output format.',
          choices: [
            'stylish',
            'json',
            'checkstyle',
            'junit',
          ] as ReadonlyArray<ScorecardClassicOutputFormat>,
          default: 'stylish' as ScorecardClassicOutputFormat,
        },
        'target-level': {
          describe: 'Target level for the scorecard.',
          type: 'string',
        },
        verbose: {
          alias: 'v',
          describe: 'Apply verbose mode.',
          type: 'boolean',
        },
      });
    },
    async (argv) => {
      const { handleScorecardClassic } = await import('./commands/scorecard-classic/index.js');
      commandWrapper(handleScorecardClassic)(argv as Arguments<ScorecardClassicArgv>);
    }
  )
  .command(
    'drift <traffic>',
    'Detect drift between recorded HTTP traffic and an OpenAPI description [experimental].',
    (yargs) =>
      yargs
        .env('REDOCLY_CLI_DRIFT')
        .positional('traffic', {
          describe: 'Path to a traffic log file or folder (HAR, Kong, Nginx/Apache JSON, NDJSON).',
          type: 'string',
        })
        .option({
          api: {
            describe: 'OpenAPI description file or folder to validate against.',
            type: 'string',
            demandOption: true,
          },
          'traffic-format': {
            describe: 'Traffic input format.',
            choices: [
              'auto',
              'har',
              'kong',
              'nginx-json',
              'apache-json',
              'ndjson',
            ] as ReadonlyArray<TrafficFormat>,
            default: 'auto' as TrafficFormat,
          },
          'report-format': {
            describe: 'Output format.',
            alias: 'format',
            choices: ['pretty', 'json', 'csv', 'sarif'] as ReadonlyArray<ReportFormat>,
            default: 'pretty' as ReportFormat,
          },
          'match-mode': {
            describe:
              'Endpoint matching mode (how requests are located via the description servers). Mutually exclusive with --server.',
            choices: ['strict-host', 'basepath'] as ReadonlyArray<MatchMode>,
            defaultDescription: 'strict-host',
          },
          'ignore-cookies': {
            describe: 'Ignore cookie-based checks (useful for logs exported without cookies).',
            type: 'boolean',
            default: false,
          },
          'ignore-headers': {
            describe:
              'Comma-separated header names to skip in undocumented-header checks. A trailing "*" matches by prefix, e.g. "x-consumer-*".',
            type: 'string',
          },
          'max-findings': {
            describe: 'Maximum findings shown in pretty output.',
            type: 'number',
            default: 10,
          },
          'min-severity': {
            describe: 'Discard findings below this severity from the report.',
            choices: ['info', 'warning', 'error'] as ReadonlyArray<FindingSeverity>,
            default: 'info' as FindingSeverity,
          },
          rules: {
            describe: 'Comma-separated builtin rules to run.',
            type: 'string',
          },
          output: {
            alias: 'o',
            describe:
              'Write the drift report (in the format selected with --format) to this file instead of stdout.',
            type: 'string',
          },
          server: {
            describe:
              'Server URL the traffic was captured against: only requests under it are considered, and the rest of their URL is treated as the API path. It replaces the description servers and the remaining path is matched against the description paths directly. Mutually exclusive with --match-mode.',
            type: 'string',
          },
          coverage: {
            describe:
              'Print how much of the description the traffic exercised: operations, parameters, schema properties, and response codes.',
            type: 'boolean',
            default: false,
          },
          'coverage-output': {
            describe:
              'Write a detailed JSON coverage report (per operation, with covered and missing items) to this file.',
            type: 'string',
          },
          config: { describe: 'Path to the config file.', type: 'string' },
          'lint-config': {
            describe: 'Severity level for config file linting.',
            choices: ['warn', 'error', 'off'] as ReadonlyArray<RuleSeverity>,
            default: 'warn' as RuleSeverity,
          },
        }),
    async (argv) => {
      const { handleDrift } = await import('./commands/drift/index.js');
      commandWrapper(handleDrift)(argv as Arguments<DriftArgv>);
    }
  )
  .command(
    'proxy',
    'Capture live HTTP traffic through a reverse proxy into a HAR file, optionally validating it against an OpenAPI description [experimental].',
    (yargs) =>
      yargs.env('REDOCLY_CLI_PROXY').option({
        target: {
          describe: 'Upstream base URL to forward captured requests to.',
          type: 'string',
          demandOption: true,
        },
        port: {
          describe: 'Port the proxy listens on.',
          type: 'number',
          default: 4040,
        },
        host: {
          describe: 'Host the proxy binds to.',
          type: 'string',
          default: '127.0.0.1',
        },
        har: {
          describe: 'Path to the HAR file where captured traffic is written.',
          type: 'string',
          demandOption: true,
        },
        api: {
          describe:
            'OpenAPI description file or folder to validate captured traffic against (live).',
          type: 'string',
        },
        'report-format': {
          describe: 'Output format for the validation report printed on shutdown.',
          alias: 'format',
          choices: ['pretty', 'json', 'csv', 'sarif'] as ReadonlyArray<ReportFormat>,
          default: 'pretty' as ReportFormat,
        },
        'match-mode': {
          describe: 'Endpoint matching mode.',
          choices: ['strict-host', 'basepath'] as ReadonlyArray<MatchMode>,
          default: 'strict-host' as MatchMode,
        },
        'ignore-cookies': {
          describe: 'Ignore cookie-based checks.',
          type: 'boolean',
          default: false,
        },
        'ignore-headers': {
          describe:
            'Comma-separated header names to skip in undocumented-header checks. A trailing "*" matches by prefix, e.g. "x-consumer-*".',
          type: 'string',
        },
        'max-findings': {
          describe: 'Maximum findings shown in pretty output.',
          type: 'number',
          default: 10,
        },
        rules: {
          describe: 'Comma-separated builtin rules to run.',
          type: 'string',
        },
        config: { describe: 'Path to the config file.', type: 'string' },
        'lint-config': {
          describe: 'Severity level for config file linting.',
          choices: ['warn', 'error', 'off'] as ReadonlyArray<RuleSeverity>,
          default: 'warn' as RuleSeverity,
        },
      }),
    async (argv) => {
      const { handleProxy } = await import('./commands/proxy/index.js');
      commandWrapper(handleProxy)(argv as Arguments<ProxyArgv>);
    }
  )
  .completion('completion', 'Generate autocomplete script for `redocly` command.')
  .demandCommand(1)
  .middleware([notify])
  .middleware(() => {
    if (cli.parsed) {
      setOptionAliases(cli.parsed.aliases);
    }
  })
  .strict().argv;

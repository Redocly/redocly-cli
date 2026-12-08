import {
  normalizeTypes,
  BaseResolver,
  resolveDocument,
  detectSpec,
  getMajorSpecVersion,
  getTypes,
  bundle,
  isPlainObject,
  logger,
  normalizeVisitors,
  walkDocument,
  Struct,
  HandledError,
  ResolveError,
  YamlParseError,
  type BundleResult,
  type CollectSpecData,
  type Config,
  type NormalizedProblem,
  type Oas3Visitor,
  type SpecVersion,
  type WalkContext,
} from '@redocly/openapi-core';
import * as colors from 'colorette';
import { sep } from 'node:path';
import { performance } from 'perf_hooks';

import type { Entrypoint } from '../../types.js';
import { renderBanner } from '../../utils/banner.js';
import {
  formatPath,
  getFallbackApisOrExit,
  printExecutionTime,
  printUnexpectedError,
} from '../../utils/miscellaneous.js';
import type { CommandArgs } from '../../wrapper.js';
import { collectMetrics } from './collect-metrics.js';
import { computeDependencyDepths } from './collectors/dependency-graph.js';
import { getScoreJson, printScoreJson } from './formatters/json.js';
import { printDebugOperation, printScoreStylish } from './formatters/stylish.js';
import { selectTopHotspots } from './hotspots.js';
import { getRecommendations } from './recommendations.js';
import {
  aggregateSubscores,
  computeAllOperationScores,
  computeDiscoverability,
  computeDocumentScores,
} from './scoring.js';
import type { DebugMediaTypeLog, ScoreErrorCode, ScoreFormat, ScoreResult } from './types.js';

const SCORE_DOCS_URL = 'https://redocly.com/docs/cli/commands/score?source=cli';
const MAX_STRUCT_ERRORS = 5;

const SPEC_NAMES: Record<string, string> = {
  openapi: 'OpenAPI',
  swagger: 'Swagger',
  asyncapi: 'AsyncAPI',
  arazzo: 'Arazzo',
  overlay: 'Overlay',
  openrpc: 'OpenRPC',
};

class ScoreError extends HandledError {
  constructor(
    message: string,
    readonly code: ScoreErrorCode
  ) {
    super(message);
  }
}

export type ScoreArgv = {
  apis?: string[];
  format: ScoreFormat;
  'operation-details'?: boolean;
  'debug-operation-id'?: string;
};

export async function handleScore({ argv, config, collectSpecData }: CommandArgs<ScoreArgv>) {
  // FIXME: replace these lines with `const { apis = [] } = argv;` when `getDeprecatedFirstApi` goes.
  // The first API stays out of `argv`, so the usage data shows that the run had no API argument.
  const firstApi = argv.apis?.length ? undefined : getDeprecatedFirstApi(config);
  const apis = firstApi === undefined ? (argv.apis ?? []) : [firstApi];
  if (apis.length === 0) {
    throw new HandledError('No API to process. Pass an API to the command: `redocly score <api>`.');
  }
  const debugOpId = argv['debug-operation-id'];
  if (debugOpId !== undefined && argv.format === 'ndjson') {
    throw new HandledError('To debug an operation, use the `stylish` or `json` format.');
  }

  // Each argument resolves on its own, so a missing file fails alone, like a file that can't be scored.
  const targets: ({ api: string; entrypoint: Entrypoint } | { api: string; error: Error })[] = [];
  for (const arg of apis) {
    try {
      const entrypoints = await getFallbackApisOrExit([arg], config);
      for (const entrypoint of entrypoints) {
        // A glob match is named by its path, a file or an alias by the argument.
        targets.push({ api: entrypoint.alias === arg ? arg : entrypoint.path, entrypoint });
      }
    } catch (error) {
      targets.push({
        api: arg,
        error: error instanceof HandledError ? new ScoreError(error.message, 'not-found') : error,
      });
    }
  }
  if (targets.length > 1 && argv.format === 'json') {
    throw new HandledError('To score several APIs in JSON, use `--format=ndjson`.');
  }

  let failedCount = 0;
  for (const target of targets) {
    const { api } = target;
    const startedAt = performance.now();
    if ('error' in target) {
      failedCount++;
      printFailure(api, startedAt, target.error, argv.format);
      continue;
    }
    try {
      const { path } = target.entrypoint;
      const { result, debugLogs } = await scoreApi(
        target.entrypoint,
        config,
        debugOpId,
        collectSpecData
      );
      if (argv.format === 'ndjson') {
        const totalTimeMs = Math.ceil(performance.now() - startedAt);
        logger.output(`${JSON.stringify({ api, totalTimeMs, ...getScoreJson(result) })}\n`);
      } else {
        printScore(
          result,
          path,
          startedAt,
          argv.format,
          !!argv['operation-details'],
          debugOpId ? { operationId: debugOpId, logs: debugLogs } : undefined
        );
      }
    } catch (error) {
      // An API that fails doesn't stop the others.
      failedCount++;
      printFailure(api, startedAt, error, argv.format);
    }
  }

  if (failedCount > 0) {
    const noun = targets.length === 1 ? 'API' : 'APIs';
    throw new HandledError(`Failed to score ${failedCount} of ${targets.length} ${noun}.`);
  }
  if (argv.format !== 'ndjson') {
    logger.info(`Learn how to improve the score: ${SCORE_DOCS_URL}\n`);
  }
}

async function scoreApi(
  { path, alias }: Entrypoint,
  config: Config,
  debugOpId: string | undefined,
  collectSpecData?: CollectSpecData
) {
  const aliasConfig = config.forAlias(alias);
  const externalRefResolver = new BaseResolver(aliasConfig.resolve);
  // The resolver rejects with the error that its return type lists.
  const rootDocument = await externalRefResolver
    .resolveDocument(null, path, true)
    .catch((error: Error) => error);
  if (rootDocument instanceof YamlParseError) {
    throw new ScoreError(
      `Failed to parse API description at ${path}:\n\n  - ${rootDocument.message}`,
      'parse'
    );
  }
  if (rootDocument instanceof ResolveError) {
    throw new ScoreError(
      `Failed to read API description at ${path}:\n\n  - ${rootDocument.message}`,
      'not-found'
    );
  }
  if (rootDocument instanceof Error) throw rootDocument;
  collectSpecData?.(rootDocument);
  const specVersion = getSpecVersion(rootDocument.parsed, path);

  let bundleResult: BundleResult;
  try {
    bundleResult = await bundle({ config: aliasConfig, doc: rootDocument, externalRefResolver });
  } catch (error) {
    // An overlay of the configuration file fails to load.
    if (error instanceof HandledError) throw new ScoreError(error.message, 'config');
    throw error;
  }
  // The score would leave out the target of a $ref that doesn't resolve.
  const bundleErrors = bundleResult.problems.filter(
    ({ severity, ignored }) => severity === 'error' && !ignored
  );
  if (bundleErrors.length > 0) {
    const causes = bundleErrors.map(formatProblem);
    // A decorator of the configuration file reports its errors here too.
    const code = bundleErrors.some(({ ruleId }) => ruleId === 'bundler')
      ? 'unresolved-ref'
      : 'config';
    throw new ScoreError(
      `Failed to resolve API description at ${path}:\n\n${causes.join('\n')}`,
      code
    );
  }
  const document = bundleResult.bundle;

  const types = normalizeTypes(
    aliasConfig.extendTypes(getTypes(specVersion), specVersion),
    aliasConfig
  );

  const resolvedRefMap = await resolveDocument({
    rootDocument: document,
    rootType: types.Root,
    externalRefResolver,
  });

  // The metrics would skip a node of the wrong type, such as `paths: hello`, and score the rest.
  const structContext: WalkContext = {
    problems: [],
    specVersion,
    config: aliasConfig,
    visitorsData: {},
  };
  walkDocument({
    document,
    rootType: types.Root,
    normalizedVisitors: normalizeVisitors(
      // `Struct` is typed for every spec; score walks only OpenAPI 3.
      [{ severity: 'error', ruleId: 'struct', visitor: Struct({}) as Oas3Visitor }],
      types
    ),
    resolvedRefMap,
    ctx: structContext,
  });
  const structErrors = structContext.problems
    .map((problem) => aliasConfig.addProblemToIgnore(problem))
    .filter(({ ignored }) => !ignored);
  if (structErrors.length > 0) {
    const causes = structErrors.slice(0, MAX_STRUCT_ERRORS).map(formatProblem);
    if (structErrors.length > MAX_STRUCT_ERRORS) {
      causes.push(`  - and ${structErrors.length - MAX_STRUCT_ERRORS} more`);
    }
    throw new ScoreError(
      `Failed to validate API description at ${path}:\n\n${causes.join('\n')}`,
      'invalid-structure'
    );
  }

  // Non-default scoring constants must be passed both to collectMetrics and computeAllOperationScores.
  const { metrics: rawMetrics, debugLogs } = collectMetrics({
    document,
    types,
    resolvedRefMap,
    ctx: { problems: [], specVersion, config: aliasConfig, visitorsData: {} },
    debugOperationId: debugOpId,
  });

  const dependencyDepths = computeDependencyDepths(rawMetrics.operations);
  const operationScores = computeAllOperationScores(rawMetrics, dependencyDepths);
  const discoverability = computeDiscoverability(rawMetrics.operationCount);
  const { agentReadiness } = computeDocumentScores(operationScores, discoverability);

  const hotspots = selectTopHotspots(rawMetrics, operationScores, dependencyDepths);

  const result: ScoreResult = {
    agentReadiness,
    discoverability,
    subscores: aggregateSubscores(operationScores),
    rawMetrics,
    hotspots,
    operationScores,
    dependencyDepths,
    ...getRecommendations(rawMetrics, dependencyDepths, agentReadiness),
  };

  return { result, debugLogs };
}

function printScore(
  result: ScoreResult,
  api: string,
  startedAt: number,
  format: string,
  operationDetails: boolean,
  debugData?: { operationId: string; logs: DebugMediaTypeLog[] }
): void {
  logger.info(`Document: ${colors.magenta(api)} score:\n`);

  switch (format) {
    case 'json':
      printScoreJson(result);
      break;
    case 'stylish':
    default:
      printScoreStylish(result, operationDetails);
      break;
  }

  if (debugData) {
    printDebugOperation(debugData.operationId, debugData.logs);
  }

  printExecutionTime('score', startedAt, api);
}

function formatProblem({ message, location: [{ source, pointer }] }: NormalizedProblem) {
  return `  - ${message} at ${formatPath(source.absoluteRef)}${pointer ?? ''}`;
}

function getSpecVersion(parsed: unknown, path: string): SpecVersion {
  if (!isPlainObject(parsed)) {
    throw new ScoreError(`${path} is empty or is not a YAML or JSON object.`, 'not-an-api');
  }
  const keyword = Object.keys(SPEC_NAMES).find((name) => name in parsed);
  if (keyword === undefined) {
    throw new ScoreError(
      `${path} is not an API description: it has no \`openapi\` field.`,
      'not-an-api'
    );
  }
  try {
    const specVersion = detectSpec(parsed);
    if (getMajorSpecVersion(specVersion) === 'oas3') return specVersion;
  } catch {
    // An unsupported version gets the error below.
  }
  throw new ScoreError(
    `The score command supports only OpenAPI 3.x, and ${path} is ${SPEC_NAMES[keyword]} ${parsed[keyword]}.`,
    'unsupported-spec'
  );
}

function printFailure(api: string, startedAt: number, error: Error, format: ScoreFormat) {
  if (!(error instanceof HandledError)) printUnexpectedError(error);
  // shortcut: a path outside the working directory stays absolute; fix it where the message is made if that shows up.
  const message = error.message.replaceAll(`${process.cwd()}${sep}`, '');
  if (format === 'ndjson') {
    const totalTimeMs = Math.ceil(performance.now() - startedAt);
    const errorCode = error instanceof ScoreError ? error.code : 'unexpected';
    logger.output(`${JSON.stringify({ api, totalTimeMs, errorCode, error: message })}\n`);
  } else if (error instanceof HandledError) {
    logger.error(`${message}\n\n`);
  }
}

// FIXME: remove this function when the deprecation period ends, a week to a month after the release.
// Before, `score` without an API took the first API of the configuration file.
// Such a run now fails, because the command processes the APIs that the command line names.
// Until then, it gets the first API as its `api` argument and a deprecation banner.
// `build-docs`, `stats`, `score`, and `scorecard-classic` each hold a copy of this function.
function getDeprecatedFirstApi(config: Config): string | undefined {
  const [firstApi] = Object.keys(config.resolvedConfig.apis ?? {});
  if (firstApi !== undefined) {
    logger.info(
      renderBanner([
        'Deprecated: score without an API takes the first API of the configuration file.',
        'A later release requires the API.',
        `Pass the API: ${colors.cyan('redocly score <api>')}`,
      ])
    );
  }
  return firstApi;
}

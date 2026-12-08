import {
  normalizeTypes,
  BaseResolver,
  resolveDocument,
  detectSpec,
  getMajorSpecVersion,
  getTypes,
  bundle,
  logger,
  HandledError,
  type BundleResult,
  type CollectSpecData,
  type Config,
} from '@redocly/openapi-core';
import * as colors from 'colorette';
import { performance } from 'perf_hooks';

import type { Entrypoint } from '../../types.js';
import { renderBanner } from '../../utils/banner.js';
import {
  formatPath,
  getFallbackApisOrExit,
  handleError,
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
import type { DebugMediaTypeLog, ScoreFormat, ScoreResult } from './types.js';

const SCORE_DOCS_URL = 'https://redocly.com/docs/cli/commands/score?source=cli';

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
      targets.push({ api: arg, error });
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
  let bundleResult: BundleResult;
  try {
    bundleResult = await bundle({ config: aliasConfig, ref: path });
  } catch (error) {
    handleError(error, path);
  }
  // The score would leave out the target of a $ref that doesn't resolve.
  const bundleErrors = bundleResult.problems.filter(
    ({ severity, ignored }) => severity === 'error' && !ignored
  );
  if (bundleErrors.length > 0) {
    const causes = bundleErrors.map(
      ({ message, location: [{ source, pointer }] }) =>
        `  - ${message} at ${formatPath(source.absoluteRef)}${pointer ?? ''}`
    );
    throw new HandledError(`Failed to resolve API description at ${path}:\n\n${causes.join('\n')}`);
  }
  const document = bundleResult.bundle;
  collectSpecData?.(document);

  const specVersion = detectSpec(document.parsed);
  if (getMajorSpecVersion(specVersion) !== 'oas3') {
    throw new HandledError(
      `The score command currently supports only OpenAPI 3.x. Detected: ${specVersion}`
    );
  }

  const types = normalizeTypes(
    aliasConfig.extendTypes(getTypes(specVersion), specVersion),
    aliasConfig
  );

  const resolvedRefMap = await resolveDocument({
    rootDocument: document,
    rootType: types.Root,
    externalRefResolver,
  });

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

function printFailure(api: string, startedAt: number, error: Error, format: ScoreFormat) {
  if (!(error instanceof HandledError)) printUnexpectedError(error);
  if (format === 'ndjson') {
    const totalTimeMs = Math.ceil(performance.now() - startedAt);
    logger.output(`${JSON.stringify({ api, totalTimeMs, error: error.message })}\n`);
  } else if (error instanceof HandledError) {
    logger.error(`${error.message}\n\n`);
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

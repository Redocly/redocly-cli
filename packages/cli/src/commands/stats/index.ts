import {
  normalizeTypes,
  BaseResolver,
  resolveDocument,
  detectSpec,
  getTypes,
  normalizeVisitors,
  walkDocument,
  bundle,
  formatProblems,
  getTotals,
  HandledError,
  type WalkContext,
  type OutputFormat,
  type Document,
} from '@redocly/openapi-core';
import { performance } from 'perf_hooks';

import { getFallbackApisOrExit, handleError } from '../../utils/miscellaneous.js';
import type { CommandArgs } from '../../wrapper.js';
import { printStats } from './print-stats/index.js';
import { resolveStatsVisitorAndAccumulator } from './visitor-and-accumulator-resolver.js';

export type StatsArgv = {
  api: string;
  format: OutputFormat;
};

export async function handleStats({ argv, config, collectSpecData }: CommandArgs<StatsArgv>) {
  const [{ path }] = await getFallbackApisOrExit([argv.api], config);
  const externalRefResolver = new BaseResolver(config.resolve);
  let rootDocument: Document;
  try {
    rootDocument = (await externalRefResolver.resolveDocument(null, path, true)) as Document;
  } catch (error) {
    handleError(error, path);
  }
  const { bundle: document, problems } = await bundle({ config, doc: rootDocument });
  // The stats would leave out the target of a $ref that doesn't resolve.
  const totals = getTotals(problems);
  if (totals.errors > 0) {
    formatProblems(problems, { totals });
    throw new HandledError(`Failed to resolve API description at ${path}.`);
  }
  collectSpecData?.(document);
  const specVersion = detectSpec(document.parsed);
  const types = normalizeTypes(config.extendTypes(getTypes(specVersion), specVersion), config);

  const { statsVisitor, statsAccumulator } = resolveStatsVisitorAndAccumulator(specVersion);

  const startedAt = performance.now();
  const ctx: WalkContext = {
    problems: [],
    specVersion,
    config,
    visitorsData: {},
  };

  const resolvedRefMap = await resolveDocument({
    rootDocument: document,
    rootType: types.Root,
    externalRefResolver,
  });

  const normalizedStatsVisitor = normalizeVisitors(
    [
      {
        severity: 'warn',
        ruleId: 'stats',
        visitor: statsVisitor,
      },
    ],
    types
  );

  walkDocument({
    document,
    rootType: types.Root,
    normalizedVisitors: normalizedStatsVisitor,
    resolvedRefMap,
    ctx,
  });

  printStats(statsAccumulator, path, startedAt, argv.format);
}

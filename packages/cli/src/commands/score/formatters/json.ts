import { logger } from '@redocly/openapi-core';

import type { ScoreResult } from '../types.js';

export function printScoreJson(result: ScoreResult): void {
  logger.output(JSON.stringify(getScoreJson(result), null, 2));
}

export function getScoreJson(result: ScoreResult) {
  return {
    agentReadiness: result.agentReadiness,
    reachableScore: result.reachableScore,
    discoverability: Math.round(result.discoverability * 100),
    subscores: result.subscores,
    rawMetrics: {
      operationCount: result.rawMetrics.operationCount,
      operations: Object.fromEntries(
        Array.from(result.rawMetrics.operations.entries()).map(([key, m]) => {
          const { refsUsed: _, editTargets: __, ...rest } = m;
          return [key, rest];
        })
      ),
    },
    operationScores: Object.fromEntries(result.operationScores),
    dependencyDepths: Object.fromEntries(result.dependencyDepths),
    hotspots: result.hotspots,
    recommendations: result.recommendations,
    designFindings: result.designFindings,
  };
}

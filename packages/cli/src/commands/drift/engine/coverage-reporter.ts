import type { CoverageSummary, MatchMode } from '../types/index.js';

interface CoverageReportMeta {
  spec: string;
  traffic: string;
  matchMode: MatchMode;
  server?: string;
}

/** Render the detailed coverage report written by `--coverage-output`. */
export function renderCoverageJson(summary: CoverageSummary, meta: CoverageReportMeta): string {
  const payload = {
    version: 1,
    meta: { ...meta, exchanges: summary.exchanges },
    totals: summary.totals,
    operations: summary.operations,
  };
  return `${JSON.stringify(payload, null, 2)}\n`;
}

import type { CoverageCount, CoverageTotals } from '@redocly/openapi-core';
import { bold, cyan, green, red, yellow } from 'colorette';

const BAR_WIDTH = 20;

function percent(count: CoverageCount): number | undefined {
  return count.total === 0 ? undefined : Math.floor((count.covered / count.total) * 100);
}

function percentLabel(pct: number | undefined): string {
  return pct === undefined ? 'n/a' : `${pct}%`;
}

function renderBar(pct: number | undefined, color: boolean): string {
  const filled = pct === undefined ? 0 : Math.floor((pct / 100) * BAR_WIDTH);
  const bar = `${'█'.repeat(filled)}${'░'.repeat(BAR_WIDTH - filled)}`;
  if (!color || pct === undefined) {
    return bar;
  }
  return pct >= 80 ? green(bar) : pct >= 50 ? yellow(bar) : red(bar);
}

/** Render the coverage of every category as a bar, a percentage, and the covered and total counts. */
export function renderCoverageOverview({
  heading,
  totals,
  color,
}: {
  heading: string;
  totals: CoverageTotals;
  color: boolean;
}): string {
  const rows: Array<[string, CoverageCount]> = [
    ['operations', totals.operations],
    ['parameters', totals.parameters],
    ['schema properties', totals.properties],
    ['response codes', totals.responses],
  ];
  const ratioWidth = Math.max(...rows.map(([, count]) => `${count.covered}/${count.total}`.length));

  const lines = [color ? bold(cyan(heading)) : heading];
  for (const [label, count] of rows) {
    const pct = percent(count);
    lines.push(
      `  ${label.padEnd(18)} ${renderBar(pct, color)} ${percentLabel(pct).padStart(5)} ${`${count.covered}/${count.total}`.padStart(ratioWidth + 3)}`
    );
  }
  return `${lines.join('\n')}\n`;
}

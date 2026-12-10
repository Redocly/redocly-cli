import { type LoggerInterface } from '@redocly/openapi-core';
import { calculateTotals, type WorkflowExecutionResult } from '@redocly/respect-core';
import { green, red, gray, yellow } from 'colorette';
import * as path from 'node:path';

import { renderTable, type Row } from './render-table.js';

// the filename column leaves this much room after the longest filename
const FILENAME_PADDING = 40;

export function displayFilesSummaryTable(
  filesResult: {
    file: string;
    executedWorkflows: WorkflowExecutionResult[];
  }[],
  logger: LoggerInterface
) {
  const rows: Row[] = filesResult.map(({ file, executedWorkflows }) => {
    const { workflows } = calculateTotals(executedWorkflows);
    const hasFailed = workflows.failed > 0;

    return [
      { text: `${hasFailed ? 'x' : '✓'} ${path.basename(file)}`, paint: hasFailed ? red : green },
      { text: String(workflows.total), paint: gray },
      { text: String(workflows.passed), paint: green },
      hasFailed ? { text: String(workflows.failed), paint: red } : { text: '-', paint: gray },
      workflows.warnings > 0
        ? { text: String(workflows.warnings), paint: yellow }
        : { text: '-', paint: gray },
    ];
  });
  const filenameWidth = Math.max(
    ...filesResult.map(({ file }) => path.basename(file).length + FILENAME_PADDING)
  );

  logger.output(
    renderTable(['Filename', 'Workflows', 'Passed', 'Failed', 'Warnings'], rows, [
      filenameWidth,
      10,
      7,
      7,
      8,
    ])
  );
}

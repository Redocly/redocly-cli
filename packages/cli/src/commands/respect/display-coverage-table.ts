import { type LoggerInterface } from '@redocly/openapi-core';
import {
  calculateCoverage,
  type OperationCoverage,
  type RunFileResult,
  type SourceDescriptionCoverage,
} from '@redocly/respect-core';
import { bold, green, isColorSupported, red } from 'colorette';
import * as path from 'node:path';

import { renderCoverageOverview } from '../../utils/render-coverage-overview.js';
import { renderTable, type Row } from './render-table.js';

export function displayCoverageTable(
  filesResult: RunFileResult[],
  logger: LoggerInterface,
  verbose?: boolean
) {
  const sections = filesResult.map(({ file, coverage = [] }) => ({
    title: path.basename(file),
    descriptions: coverage.map((description) => ({ label: description.name, description })),
  }));

  if (filesResult.length > 1) {
    // several files can use the same API description, so it is measured again for all of them together
    sections.push({
      title: 'All files',
      descriptions: calculateCoverage(filesResult).map((description) => ({
        label: description.url,
        description,
      })),
    });
  }

  const totalDescriptions = sections[sections.length - 1].descriptions;
  if (totalDescriptions.length === 0) {
    logger.output(
      '  API coverage is not measured, because no OpenAPI source description is used.\n'
    );
    return;
  }

  let output = sections
    .flatMap(({ title, descriptions }) =>
      descriptions.map(({ label, description: { totals } }) =>
        renderCoverageOverview({
          heading: `API coverage of ${label} (${title})`,
          totals,
          color: isColorSupported,
        })
      )
    )
    .join('\n');

  for (const { label, description } of totalDescriptions) {
    output += verbose
      ? formatOperationsDetails(label, description)
      : formatNotCoveredOperations(label, description);
  }

  logger.output(output);
}

function formatOperation({ method, path: operationPath, operationId }: OperationCoverage): string {
  return `${method} ${operationPath}${operationId ? ` (${operationId})` : ''}`;
}

function formatNotCoveredOperations(label: string, description: SourceDescriptionCoverage): string {
  const notCovered = description.operations.filter(({ missing }) =>
    missing.some((item) => item.kind === 'operation')
  );
  if (notCovered.length === 0) {
    return '';
  }

  const lines = notCovered.map((operation) => `    ${formatOperation(operation)}`);

  return `\n  Operations of ${bold(label)} that no step called:\n${lines.join('\n')}\n`;
}

function formatOperationsDetails(label: string, description: SourceDescriptionCoverage): string {
  const rows = description.operations.map(formatOperationRow);

  return `\n${renderTable(
    [`Operations of ${label}`, 'Parameters', 'Response codes', 'Schema properties'],
    rows,
    { groupHeader: { title: 'Not covered', firstColumn: 1 }, maxWidth: process.stdout.columns }
  )}`;
}

// The not covered parameters, response codes, and schema properties of an operation, side by side.
function formatOperationRow(operation: OperationCoverage): Row {
  const { method, path: operationPath, operationId, covered, missing } = operation;
  const { missingProperties = 0 } = operation;
  const isCalled = covered.some((item) => item.kind === 'operation');
  // the operationId has a line of its own, so a long one does not widen the table
  const operationLines = [
    `${isCalled ? '✓' : 'x'} ${method} ${operationPath}`,
    ...(operationId ? [`  ${operationId}`] : []),
  ];

  const parameters = missing.flatMap((item) =>
    item.kind === 'parameter' ? [`${item.name} (${item.in})`] : []
  );
  const responses = missing.flatMap((item) => (item.kind === 'response' ? [item.status] : []));
  // a property is followed by the response code of its body, or by `request`
  const properties = missing.flatMap((item) =>
    item.kind === 'property' ? [`${item.path} (${item.status ?? item.target})`] : []
  );
  // the properties of an operation that no step called are counted instead of being listed
  if (missingProperties > 0) {
    properties.push(`all ${missingProperties}`);
  }

  return [
    { text: operationLines.join('\n'), paint: isCalled ? green : red },
    ...[parameters, responses, properties].map((names) => ({ text: names.join('\n'), paint: red })),
  ];
}

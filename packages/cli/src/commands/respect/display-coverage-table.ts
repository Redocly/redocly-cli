import { type CoverageCount, type CoverageItem, type LoggerInterface } from '@redocly/openapi-core';
import {
  calculateCoverage,
  type RunFileResult,
  type SourceDescriptionCoverage,
} from '@redocly/respect-core';
import { bold, gray, isColorSupported, red } from 'colorette';
import * as path from 'node:path';

import { renderCoverageOverview } from '../../utils/render-coverage-overview.js';

// the width of the operations table when the output is not a terminal
const DEFAULT_TABLE_WIDTH = 120;
// the operation column and the `Not covered` column are not narrowed below this width
const MIN_COLUMN_WIDTH = 24;
// a `Not covered` list names this many items, and gives the number of the others
const MAX_LISTED_NAMES = 10;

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

  if (verbose) {
    for (const { label, description } of totalDescriptions) {
      output += `\n${formatOperationsCoverage(label, description, process.stdout.columns)}`;
    }
  } else {
    output += '\n  Run with --verbose to see what is not covered in every operation.\n';
  }

  logger.output(output);
}

/**
 * The coverage of every operation in numbers, and what a called operation still misses, topic by topic.
 * The table fits the width: a long path or list continues on the next line.
 */
export function formatOperationsCoverage(
  label: string,
  { operations, totals }: SourceDescriptionCoverage,
  maxWidth = DEFAULT_TABLE_WIDTH
): string {
  const methodWidth = Math.max(...operations.map(({ method }) => method.length));
  const rows = operations.map(({ method, path: operationPath, covered, missing, ...operation }) => {
    const countOf = (kind: CoverageItem['kind'], notListed = 0) => {
      const coveredCount = covered.filter((item) => item.kind === kind).length;
      const missingCount = missing.filter((item) => item.kind === kind).length + notListed;
      return formatCount({ covered: coveredCount, total: coveredCount + missingCount });
    };
    const isCalled = covered.some((item) => item.kind === 'operation');

    return {
      name: `${method.padEnd(methodWidth)} ${operationPath}`,
      // a path continues under the path, not under the method
      nameIndent: ' '.repeat(methodWidth + 1),
      counts: [
        countOf('parameter'),
        countOf('response'),
        // the properties of an operation that no step called are counted, not listed
        countOf('property', operation.missingProperties),
      ],
      notCovered: isCalled ? formatNotCoveredTopics(missing) : ['not called'],
      isCalled,
    };
  });
  const headerRow = {
    name: `Operations of ${label}`,
    nameIndent: '  ',
    counts: ['Parameters', 'Response codes', 'Schema properties'],
    notCovered: ['Not covered'],
    isCalled: true,
  };
  const totalsRow = {
    name: 'All operations',
    nameIndent: '  ',
    counts: [totals.parameters, totals.responses, totals.properties].map(formatCount),
    notCovered: [`${totals.operations.covered} of ${totals.operations.total} operations called`],
    isCalled: true,
  };
  const allRows = [headerRow, ...rows, totalsRow];

  const countWidths = [0, 1, 2].map((countIndex) =>
    Math.max(...allRows.map(({ counts }) => counts[countIndex].length))
  );
  // the count columns, with two spaces before each of them and two after the last one
  const countsWidth = countWidths.reduce((sum, width) => sum + width + 2, 2);
  // the operation column takes up to half of the width that the counts leave
  const nameWidth = Math.min(
    Math.max(...allRows.map(({ name }) => name.length)),
    Math.max(MIN_COLUMN_WIDTH, Math.floor((maxWidth - countsWidth) / 2))
  );
  const notCoveredWidth = Math.max(MIN_COLUMN_WIDTH, maxWidth - nameWidth - countsWidth);

  const [headerLines, ...bodyLines] = allRows.map(
    ({ name, nameIndent, counts, notCovered, isCalled }) => {
      const nameLines = wrapText(name, nameWidth, nameIndent);
      const notCoveredLines = notCovered.flatMap((line) => wrapText(line, notCoveredWidth, '  '));
      const lineCount = Math.max(nameLines.length, notCoveredLines.length);

      return Array.from({ length: lineCount }, (_, lineIndex) => {
        const columns = [
          (nameLines[lineIndex] ?? '').padEnd(nameWidth),
          ...counts.map((count, countIndex) =>
            (lineIndex === 0 ? count : '').padStart(countWidths[countIndex])
          ),
        ].join('  ');
        const notCoveredText = notCoveredLines[lineIndex] ?? '';
        return {
          length: `${columns}  ${notCoveredText}`.trimEnd().length,
          text: `${columns}  ${isCalled ? notCoveredText : red(notCoveredText)}`.trimEnd(),
        };
      });
    }
  );
  const lines = [headerLines, ...bodyLines].flat();
  const rule = gray('-'.repeat(Math.max(...lines.map(({ length }) => length))));
  const textsOf = (rowLines: { text: string }[]) => rowLines.map(({ text }) => text);

  return `${[
    ...textsOf(headerLines).map((line) => bold(line)),
    rule,
    ...textsOf(bodyLines.slice(0, -1).flat()),
    rule,
    ...textsOf(bodyLines[bodyLines.length - 1]),
  ].join('\n')}\n`;
}

function formatCount({ covered, total }: CoverageCount): string {
  return total === 0 ? '-' : `${covered}/${total}`;
}

// What is not covered, a line for each topic: the parameters of a location, the response codes, and the properties of a body.
function formatNotCoveredTopics(missing: CoverageItem[]): string[] {
  const topics = new Map<string, string[]>();
  const add = (topic: string, name: string) =>
    topics.set(topic, [...(topics.get(topic) ?? []), name]);
  const missingStatuses = missing.flatMap((item) =>
    item.kind === 'response' ? [item.status] : []
  );

  for (const item of missing) {
    if (item.kind === 'parameter') {
      add(`${item.in} parameters`, item.name);
    }
  }
  if (missingStatuses.length > 0) {
    topics.set('response codes', missingStatuses);
  }
  for (const item of missing) {
    // a response that no step received is in `response codes`, and its properties are not repeated
    if (item.kind === 'property' && !missingStatuses.includes(item.status ?? '')) {
      add(item.status ? `${item.status} body` : 'request body', item.path);
    }
  }

  return Array.from(topics, ([topic, names]) => {
    const listed = names.slice(0, MAX_LISTED_NAMES).join(', ');
    const notListed = names.length - MAX_LISTED_NAMES;
    return `${topic}: ${listed}${notListed > 0 ? `, and ${notListed} more` : ''}`;
  });
}

// Breaks a text into lines that fit the width: before a space where it can, or else inside a path or a name.
// The lines after the first start with the indent.
function wrapText(text: string, width: number, indent: string): string[] {
  const lines: string[] = [];
  let rest = text;
  while (rest.length > width) {
    // a break inside the indent would not shorten the rest
    const breakIndex =
      [[' '], ['/', '.'], ['-', '_', '[']]
        .map((separators) =>
          Math.max(...separators.map((separator) => rest.lastIndexOf(separator, width)))
        )
        .find((separatorIndex) => separatorIndex > indent.length) ?? width;
    lines.push(rest.slice(0, breakIndex));
    rest = `${indent}${rest.slice(breakIndex).trimStart()}`;
  }

  return [...lines, rest];
}

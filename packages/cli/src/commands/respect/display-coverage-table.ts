import { type CoverageCount, type CoverageItem, type LoggerInterface } from '@redocly/openapi-core';
import {
  calculateCoverage,
  type RunFileResult,
  type SourceDescriptionCoverage,
} from '@redocly/respect-core';
import { bold, gray, isColorSupported, red } from 'colorette';
import * as path from 'node:path';

import { renderCoverageOverview } from '../../utils/render-coverage-overview.js';
import { stripAnsiCodes } from '../../utils/strip-ansi-codes.js';

// the texts in the `Not covered` column are not wrapped to less than this width
const MIN_NOT_COVERED_WIDTH = 24;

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
 * In a terminal, the texts of the last column continue on the next line where they do not fit the width.
 */
export function formatOperationsCoverage(
  label: string,
  { operations, totals }: SourceDescriptionCoverage,
  maxWidth?: number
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
  rows.push({
    name: 'All operations',
    counts: [totals.parameters, totals.responses, totals.properties].map(formatCount),
    notCovered: [`${totals.operations.covered} of ${totals.operations.total} operations called`],
    isCalled: true,
  });

  const headers = [`Operations of ${label}`, 'Parameters', 'Response codes', 'Schema properties'];
  const nameWidth = Math.max(headers[0].length, ...rows.map(({ name }) => name.length));
  const countWidths = [0, 1, 2].map((countIndex) =>
    Math.max(headers[countIndex + 1].length, ...rows.map(({ counts }) => counts[countIndex].length))
  );
  const formatLine = (name: string, counts: string[], notCovered = '') =>
    [
      name.padEnd(nameWidth),
      ...counts.map((count, countIndex) => count.padStart(countWidths[countIndex])),
      notCovered,
    ]
      .join('  ')
      .trimEnd();
  // the columns before `Not covered`, each followed by two spaces
  const notCoveredStart = countWidths.reduce((sum, width) => sum + width + 2, nameWidth + 2);
  const notCoveredWidth = (maxWidth ?? Infinity) - notCoveredStart;

  const lines = rows.flatMap(({ name, counts, notCovered, isCalled }) => {
    const texts = (
      notCoveredWidth >= MIN_NOT_COVERED_WIDTH
        ? notCovered.flatMap((text) => wrapWords(text, notCoveredWidth))
        : notCovered
    ).map((text) => (isCalled ? text : red(text)));
    return [
      formatLine(name, counts, texts[0]),
      ...texts.slice(1).map((text) => `${' '.repeat(notCoveredStart)}${text}`),
    ];
  });
  const header = formatLine(headers[0], headers.slice(1), 'Not covered');
  const rule = gray(
    '-'.repeat(
      Math.min(
        maxWidth ?? Infinity,
        Math.max(...[header, ...lines].map((line) => stripAnsiCodes(line).length))
      )
    )
  );

  return `${[bold(header), rule, ...lines.slice(0, -1), rule, lines[lines.length - 1]].join('\n')}\n`;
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

  return Array.from(topics, ([topic, names]) => `${topic}: ${names.join(', ')}`);
}

// Breaks a line between words where it does not fit the width; the lines after the first start with two spaces.
function wrapWords(line: string, width: number): string[] {
  const lines: string[] = [];
  let current = '';
  for (const word of line.split(' ')) {
    if (current && current.length + 1 + word.length > width) {
      lines.push(current);
      current = `  ${word}`;
    } else {
      current = current ? `${current} ${word}` : word;
    }
  }

  return [...lines, current];
}

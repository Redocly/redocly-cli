import { gray } from 'colorette';

export interface Cell {
  // a text with line breaks takes several lines of its row
  text: string;
  paint: (text: string) => string;
}

// a missing cell is rendered empty
export type Row = (Cell | undefined)[];

// a column is not narrowed below this width to fit the table
const MIN_NARROWED_WIDTH = 8;

function plain(text: string): string {
  return text;
}

// Breaks a line into lines that fit the width: before a `/`, `.`, `-`, `_`, or a space where one is near the end.
function wrapText(text: string, width: number): string[] {
  const lines: string[] = [];
  let rest = text;
  while (rest.length > width) {
    const separatorIndex = Math.max(
      ...['/', '.', '-', '_', ' '].map((separator) => rest.lastIndexOf(separator, width))
    );
    // a continuation starts with two spaces and its separator, so a break there would not shorten it
    const breakIndex = separatorIndex > 2 ? separatorIndex : width;
    lines.push(rest.slice(0, breakIndex));
    rest = `  ${rest.slice(breakIndex).trimStart()}`;
  }
  lines.push(rest);

  return lines;
}

/**
 * Draws a box table. A column is as wide as its longest text, and at least as wide as its minimal width.
 * A group header puts one title above the columns from `firstColumn` to the last one.
 * A table that is wider than the maximal width gets its widest columns narrowed, and their texts continue on the next line.
 */
export function renderTable(
  headers: string[],
  rows: Row[],
  {
    minWidths = [],
    groupHeader,
    maxWidth,
  }: {
    minWidths?: number[];
    groupHeader?: { title: string; firstColumn: number };
    maxWidth?: number;
  } = {}
): string {
  const widths = headers.map((header, columnIndex) =>
    Math.max(
      header.length,
      minWidths[columnIndex] ?? 0,
      ...rows.flatMap((row) =>
        (row[columnIndex]?.text ?? '').split('\n').map((line) => line.length)
      )
    )
  );
  if (maxWidth) {
    // a column takes its width, a space on both sides, and a border; one more border closes the table
    while (widths.reduce((sum, width) => sum + width + 3, 1) > maxWidth) {
      const narrowable = widths.map((width) => (width > MIN_NARROWED_WIDTH ? width : 0));
      const widest = Math.max(...narrowable);
      if (widest === 0) {
        break;
      }
      widths[narrowable.indexOf(widest)]--;
    }
  }
  const border = (left: string, middle: string, right: string, columnWidths = widths) =>
    `${left}${columnWidths.map((width) => '─'.repeat(width + 2)).join(middle)}${right}`;
  const headerCells = (texts: (string | undefined)[], columnWidths = widths) =>
    texts.map((text = '', columnIndex) => ` ${text.padEnd(columnWidths[columnIndex])} `).join('│');
  const wrappedHeaders = widths.map((width, columnIndex) => wrapText(headers[columnIndex], width));
  const headerLinesAt = (lineIndex: number, firstColumn = 0) =>
    wrappedHeaders.slice(firstColumn).map((lines) => lines[lineIndex]);

  let headerLines: string[];
  if (groupHeader) {
    const { title, firstColumn } = groupHeader;
    const ownWidths = widths.slice(0, firstColumn);
    const groupWidths = widths.slice(firstColumn);
    // the grouped columns and the borders between them
    const groupWidth = groupWidths.reduce((sum, width) => sum + width + 3, -3);
    // the grouped headers start two lines lower, under the title and its border
    const lineCount = Math.max(
      ...wrappedHeaders.map((lines, columnIndex) =>
        columnIndex < firstColumn ? lines.length : lines.length + 2
      )
    );
    headerLines = [border('┌', '┬', '┐', [...ownWidths, groupWidth])];
    for (let lineIndex = 0; lineIndex < lineCount; lineIndex++) {
      const ownCells = headerCells(headerLinesAt(lineIndex).slice(0, firstColumn), ownWidths);
      const groupCells =
        lineIndex === 0
          ? `│${headerCells([title], [groupWidth])}│`
          : lineIndex === 1
            ? border('├', '┬', '┤', groupWidths)
            : `│${headerCells(headerLinesAt(lineIndex - 2, firstColumn), groupWidths)}│`;
      headerLines.push(`│${ownCells}${groupCells}`);
    }
  } else {
    const lineCount = Math.max(...wrappedHeaders.map((lines) => lines.length));
    headerLines = [border('┌', '┬', '┐')];
    for (let lineIndex = 0; lineIndex < lineCount; lineIndex++) {
      headerLines.push(`│${headerCells(headerLinesAt(lineIndex))}│`);
    }
  }

  let output = headerLines.map((headerLine) => `${gray(headerLine)}\n`).join('');
  output += `${gray(border('├', '┼', '┤'))}\n`;
  for (const row of rows) {
    const cellLines = widths.map((width, columnIndex) =>
      (row[columnIndex]?.text ?? '').split('\n').flatMap((line) => wrapText(line, width))
    );
    const lineCount = Math.max(...cellLines.map((lines) => lines.length));
    for (let lineIndex = 0; lineIndex < lineCount; lineIndex++) {
      const cells = widths.map((width, columnIndex) => {
        const paint = row[columnIndex]?.paint ?? plain;
        // pad the text first, then add the colors
        return ` ${paint((cellLines[columnIndex][lineIndex] ?? '').padEnd(width))} `;
      });
      output += `${gray('│')}${cells.join(gray('│'))}${gray('│')}\n`;
    }
  }
  output += `${gray(border('└', '┴', '┘'))}\n`;

  return output;
}

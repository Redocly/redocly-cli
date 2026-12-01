import { gray } from 'colorette';

export interface Cell {
  text: string;
  paint: (text: string) => string;
}

// a missing cell is rendered empty
export type Row = (Cell | undefined)[];

function plain(text: string): string {
  return text;
}

/**
 * Draws a box table. A column is as wide as its longest text, and at least as wide as its minimal width.
 * A group header puts one title above the columns from `firstColumn` to the last one.
 */
export function renderTable(
  headers: string[],
  rows: Row[],
  {
    minWidths = [],
    groupHeader,
  }: { minWidths?: number[]; groupHeader?: { title: string; firstColumn: number } } = {}
): string {
  const widths = headers.map((header, columnIndex) =>
    Math.max(
      header.length,
      minWidths[columnIndex] ?? 0,
      ...rows.map((row) => row[columnIndex]?.text.length ?? 0)
    )
  );
  const border = (left: string, middle: string, right: string, columnWidths = widths) =>
    `${left}${columnWidths.map((width) => '─'.repeat(width + 2)).join(middle)}${right}`;
  const headerCells = (texts: string[], columnWidths = widths) =>
    texts.map((text, columnIndex) => ` ${text.padEnd(columnWidths[columnIndex])} `).join('│');

  let headerLines: string[];
  if (groupHeader) {
    const { title, firstColumn } = groupHeader;
    const ownWidths = widths.slice(0, firstColumn);
    const groupWidths = widths.slice(firstColumn);
    // the grouped columns and the borders between them
    const groupWidth = groupWidths.reduce((sum, width) => sum + width + 3, -3);
    const topWidths = [...ownWidths, groupWidth];
    const emptyCells = headerCells(
      ownWidths.map(() => ''),
      ownWidths
    );
    headerLines = [
      border('┌', '┬', '┐', topWidths),
      `│${headerCells([...headers.slice(0, firstColumn), title], topWidths)}│`,
      `│${emptyCells}${border('├', '┬', '┤', groupWidths)}`,
      `│${emptyCells}│${headerCells(headers.slice(firstColumn), groupWidths)}│`,
    ];
  } else {
    headerLines = [border('┌', '┬', '┐'), `│${headerCells(headers)}│`];
  }

  let output = headerLines.map((headerLine) => `${gray(headerLine)}\n`).join('');
  output += `${gray(border('├', '┼', '┤'))}\n`;
  for (const row of rows) {
    const cells = widths.map((width, columnIndex) => {
      const { text, paint } = row[columnIndex] ?? { text: '', paint: plain };
      // pad the text first, then add the colors
      return ` ${paint(text.padEnd(width))} `;
    });
    output += `${gray('│')}${cells.join(gray('│'))}${gray('│')}\n`;
  }
  output += `${gray(border('└', '┴', '┘'))}\n`;

  return output;
}

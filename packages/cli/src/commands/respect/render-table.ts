import { gray } from 'colorette';

export interface Cell {
  text: string;
  paint: (text: string) => string;
}

// a missing cell is rendered empty
export type Row = (Cell | undefined)[];

export function plain(text: string): string {
  return text;
}

/** Draws a box table. A column is as wide as its longest text, and at least as wide as its minimal width. */
export function renderTable(headers: string[], rows: Row[], minWidths: number[] = []): string {
  const widths = headers.map((header, columnIndex) =>
    Math.max(
      header.length,
      minWidths[columnIndex] ?? 0,
      ...rows.map((row) => row[columnIndex]?.text.length ?? 0)
    )
  );
  const line = (left: string, middle: string, right: string) =>
    gray(`${left}${widths.map((width) => '─'.repeat(width + 2)).join(middle)}${right}`);

  let output = `${line('┌', '┬', '┐')}\n`;
  output += `${gray(`│${headers.map((header, columnIndex) => ` ${header.padEnd(widths[columnIndex])} `).join('│')}│`)}\n`;
  output += `${line('├', '┼', '┤')}\n`;
  for (const row of rows) {
    const cells = widths.map((width, columnIndex) => {
      const { text, paint } = row[columnIndex] ?? { text: '', paint: plain };
      // pad the text first, then add the colors
      return ` ${paint(text.padEnd(width))} `;
    });
    output += `${gray('│')}${cells.join(gray('│'))}${gray('│')}\n`;
  }
  output += `${line('└', '┴', '┘')}\n`;

  return output;
}

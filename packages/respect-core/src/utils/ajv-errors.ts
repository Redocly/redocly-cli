import { escapePointerFragment, isPlainObject, type AjvErrorObject } from '@redocly/openapi-core';
import { bold, gray, magentaBright, red } from 'colorette';

import { RESET_ESCAPE_CODE } from '../modules/logger-output/helpers.js';

type Position = { line: number; start: number; end: number };

const LINES_ABOVE = 2;
const LINES_BELOW = 3;

// Prints the errors over the data: the messages for each failing value, and the lines of the data around it.
export function printErrors(data: unknown, errors: AjvErrorObject[]): string {
  const { lines, keys, values } = printJson(data);

  const errorsByPosition = new Map<Position | undefined, AjvErrorObject[]>();
  for (const error of errors) {
    const failedProperty = getFailedProperty(error);
    const position =
      failedProperty === undefined
        ? values.get(error.instancePath)
        : keys.get(`${error.instancePath}/${escapePointerFragment(failedProperty)}`);
    errorsByPosition.set(position, [...(errorsByPosition.get(position) ?? []), error]);
  }

  const output = Array.from(errorsByPosition, ([position, positionErrors]) => {
    // The branches of `anyOf` and `oneOf` often report the same message for one value.
    const messages = new Set(
      positionErrors.map((error) =>
        red(`${bold(error.keyword.toUpperCase())} ${error.message}${printDetails(error)}`)
      )
    );
    const [{ keyword, message }] = positionErrors;
    const label =
      messages.size === 1 ? red(bold(`👈🏽  ${magentaBright(keyword)} ${message}`)) : '👈🏽';

    return [...messages, ...(position ? ['', ...printFrame(lines, position, label)] : [])].join(
      '\n'
    );
  }).join('\n\n');

  return `${RESET_ESCAPE_CODE}\n${output}${RESET_ESCAPE_CODE}\n`;
}

// The property that an error is about, when the error is reported on the object that holds the property.
function getFailedProperty(error: AjvErrorObject): string | undefined {
  return (
    error.params.additionalProperty ??
    error.params.unevaluatedProperty ??
    error.params.propertyName ??
    error.propertyName
  );
}

// The messages of these errors do not name the property or the allowed values.
function printDetails(error: AjvErrorObject): string {
  const failedProperty = getFailedProperty(error);
  let details: unknown[] = failedProperty === undefined ? [] : [failedProperty];
  if (error.keyword === 'enum') details = error.params.allowedValues;
  if (error.keyword === 'const') details = [error.params.allowedValue];

  return details.length ? `: ${details.map((detail) => JSON.stringify(detail)).join(', ')}.` : '';
}

// Prints the data as `JSON.stringify(data, null, 2)` does, and records where each key and each value starts.
// The key of the maps is the JSON Pointer that Ajv reports as `instancePath`.
function printJson(data: unknown) {
  const lines = [''];
  const keys = new Map<string, Position>();
  const values = new Map<string, Position>();

  const write = (text: string): Position => {
    const line = lines.length - 1;
    const start = lines[line].length;
    lines[line] += text;
    return { line, start, end: start + text.length };
  };

  const printValue = (value: unknown, pointer: string, indentation: string) => {
    const entries = Array.isArray(value) || isPlainObject(value) ? Object.entries(value) : [];
    if (!entries.length) {
      values.set(pointer, write(JSON.stringify(value)));
      return;
    }
    // An object or an array that takes several lines is marked at its opening bracket only.
    values.set(pointer, write(Array.isArray(value) ? '[' : '{'));
    entries.forEach(([key, item], index) => {
      const itemPointer = `${pointer}/${escapePointerFragment(key)}`;
      lines.push(`${indentation}  `);
      if (!Array.isArray(value)) {
        keys.set(itemPointer, write(JSON.stringify(key)));
        write(': ');
      }
      printValue(item, itemPointer, `${indentation}  `);
      if (index < entries.length - 1) write(',');
    });
    lines.push(indentation);
    write(Array.isArray(value) ? ']' : '}');
  };
  printValue(data, '', '');

  return { lines, keys, values };
}

function printFrame(lines: string[], { line, start, end }: Position, label: string): string[] {
  const firstLine = Math.max(line - LINES_ABOVE, 0);
  const lastLine = Math.min(line + LINES_BELOW, lines.length - 1);
  const numberWidth = String(lastLine + 1).length;

  return lines.slice(firstLine, lastLine + 1).flatMap((text, index) => {
    const lineNumber = String(firstLine + index + 1).padStart(numberWidth);
    if (firstLine + index !== line) {
      return ` ${gray(` ${lineNumber} |`)} ${text}`;
    }
    return [
      `${red(bold('>'))}${gray(` ${lineNumber} |`)} ${text}`,
      ` ${gray(` ${' '.repeat(numberWidth)} |`)} ${' '.repeat(start)}${red(bold('^'.repeat(end - start)))} ${label}`,
    ];
  });
}

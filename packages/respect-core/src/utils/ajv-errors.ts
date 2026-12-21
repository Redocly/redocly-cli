import {
  Source,
  escapePointerFragment,
  getCodeframe,
  getLineColLocation,
  type AjvErrorObject,
} from '@redocly/openapi-core';
import { bold, red } from 'colorette';

import { RESET_ESCAPE_CODE } from '../modules/logger-output/helpers.js';

// Prints the errors over the data: the messages for each failing value, and the lines of the data around it.
export function printErrors(data: unknown, errors: AjvErrorObject[]): string {
  const source = new Source('response', JSON.stringify(data, null, 2));

  // The errors on one value have the same code frame, and the branches of `anyOf` and `oneOf` often report the same message.
  const messagesByCodeframe = new Map<string, Set<string>>();
  for (const error of errors) {
    const failedProperty = getFailedProperty(error);
    const path =
      failedProperty === undefined
        ? error.instancePath
        : `${error.instancePath}/${escapePointerFragment(failedProperty)}`;
    const codeframe = getCodeframe(
      getLineColLocation({
        source,
        // The pointer is read as percent-encoded, and Ajv does not encode `%`.
        pointer: `#${path.replaceAll('%', '%25')}`,
        reportOnKey: failedProperty !== undefined,
      }),
      // Carets mark the value instead of a color, because the message also goes to the JSON logs.
      false
    );
    const message = red(
      `${bold(error.keyword.toUpperCase())} ${error.message}${printDetails(error)}`
    );
    messagesByCodeframe.set(
      codeframe,
      (messagesByCodeframe.get(codeframe) ?? new Set()).add(message)
    );
  }

  const output = Array.from(messagesByCodeframe, ([codeframe, messages]) =>
    [...messages, '', codeframe].join('\n')
  ).join('\n\n');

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

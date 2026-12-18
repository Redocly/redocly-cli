import type { ValidationError } from '../types/index.js';

function capitalize(assertionId: string): string {
  return assertionId.charAt(0).toUpperCase() + assertionId.slice(1);
}

/** Reports options that set no `min` and no `max`. */
export function checkMinOrMaxIsSet(
  assertionId: string,
  options: Record<string, unknown>,
  path: string
): ValidationError[] {
  if (options.min === undefined && options.max === undefined) {
    return [
      { message: `${capitalize(assertionId)} requires at least one of "min" or "max"`, path },
    ];
  }
  return [];
}

/** Reports a `min` that is above `max`. The schema of each option checks its type. */
export function checkMinNotAboveMax(
  assertionId: string,
  options: Record<string, unknown>,
  path: string
): ValidationError[] {
  const { min, max } = options;
  if (typeof min === 'number' && typeof max === 'number' && min > max) {
    const message = `${capitalize(assertionId)} "min" (${min}) must not exceed "max" (${max})`;
    return [{ message, path }];
  }
  return [];
}

/**
 * Checks `min` and `max` of an assertion that counts items. A count cannot be negative, so `min`
 * must be a positive integer and `max` a non-negative integer.
 */
export function checkCountBounds(
  assertionId: string,
  options: Record<string, unknown>,
  path: string
): ValidationError[] {
  const errors: ValidationError[] = [];
  const { min, max } = options;

  if (typeof min === 'number' && (!Number.isInteger(min) || min < 1)) {
    errors.push({
      message:
        `The ${assertionId} option "min" must be a positive integer ` +
        `(${min} could never be violated by a real count)`,
      path: `${path}.min`,
    });
  }

  if (typeof max === 'number' && (!Number.isInteger(max) || max < 0)) {
    errors.push({
      message:
        `The ${assertionId} option "max" must be a non-negative integer ` +
        `(${max} would be violated by every real count)`,
      path: `${path}.max`,
    });
  }

  return errors;
}

/**
 * Reports a pattern that is not a valid regular expression. `description` names the option at
 * the start of the message, for example `Pattern token`. The schema of the option reports a
 * pattern that is not a string.
 */
export function checkRegex(pattern: unknown, description: string, path: string): ValidationError[] {
  if (typeof pattern !== 'string') return [];
  try {
    new RegExp(pattern);
    return [];
  } catch (error) {
    // The message of the engine can repeat this message and the pattern:
    // `Invalid regular expression: /(a/: Unterminated group`.
    let reason = error instanceof Error ? error.message : String(error);
    for (const prefix of ['Invalid regular expression: ', `/${pattern}/: `]) {
      if (reason.startsWith(prefix)) {
        reason = reason.slice(prefix.length);
      }
    }
    return [
      {
        message: `${description} is not a valid regular expression: "${pattern}" (${reason})`,
        path,
      },
    ];
  }
}

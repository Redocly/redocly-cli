import { checkPathCasing, HandledError, logger } from '@redocly/openapi-core';

function findPathCasingError(filePaths: string[]): string | undefined {
  // Each folder is listed once for all the paths.
  const folderEntries = new Map<string, string[]>();
  for (const filePath of filePaths) {
    const casingError = checkPathCasing(filePath, process.cwd(), folderEntries);
    if (casingError !== undefined) return casingError;
  }
  return undefined;
}

// Fails when the letter case of a path differs from the name on disk; for use inside a command.
export function validatePathCasing(filePath: string): string {
  validateEachPathCasing([filePath]);
  return filePath;
}

export function validateEachPathCasing(filePaths: string[]): string[] {
  const casingError = findPathCasingError(filePaths);
  if (casingError !== undefined) {
    throw new HandledError(casingError);
  }
  return filePaths;
}

// The same check for the `coerce` of an option.
// yargs prints the whole command help before an error that `coerce` throws, so the message is printed here.
export function coercePathCasing(filePath: string): string {
  coerceEachPathCasing([filePath]);
  return filePath;
}

export function coerceEachPathCasing(filePaths: string[]): string[] {
  // yargs calls `coerce` of an array option without a value when the option is absent.
  const casingError = findPathCasingError(filePaths ?? []);
  if (casingError !== undefined) {
    logger.error(`${casingError}\n\n`);
    process.exit(1);
  }
  return filePaths;
}

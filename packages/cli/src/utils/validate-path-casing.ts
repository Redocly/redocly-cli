import { checkPathCasing, HandledError } from '@redocly/openapi-core';

// Fails for a path that opens on macOS and Windows but not on Linux, where file names are case-sensitive.
export function validatePathCasing(filePath: string): string {
  validateEachPathCasing([filePath]);
  return filePath;
}

export function validateEachPathCasing(filePaths: string[]): string[] {
  // Each folder is listed once for all the paths.
  const folderEntries = new Map<string, string[]>();
  // yargs calls `coerce` of an array option without a value when the option is absent.
  for (const filePath of filePaths ?? []) {
    const casingError = checkPathCasing(filePath, process.cwd(), folderEntries);
    if (casingError !== undefined) {
      throw new HandledError(casingError);
    }
  }
  return filePaths;
}

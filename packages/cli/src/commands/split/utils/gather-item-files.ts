import { escapePointerFragment, isRef } from '@redocly/openapi-core';

import { assertWithinDir } from '../../../utils/assert-within-dir.js';
import { pathToFilename } from '../../../utils/miscellaneous.js';
import { getFileNamePath, type FileNameConflict } from './get-file-name-path.js';

export function gatherItemFiles(
  items: Record<string, unknown> | undefined,
  pointer: string,
  baseDir: string,
  outDir: string,
  pathSeparator: string,
  ext: string,
  conflicts: FileNameConflict[]
) {
  const itemFiles: Record<string, string> = {};
  const takenFileNames = new Map<string, string>();
  for (const [itemName, item] of Object.entries(items || {})) {
    if (isRef(item)) continue;
    const itemFile = getFileNamePath(
      outDir,
      pathToFilename(itemName, pathSeparator),
      ext,
      takenFileNames,
      { conflicts, pointer: `${pointer}/${escapePointerFragment(itemName)}` }
    );
    assertWithinDir(baseDir, itemFile, itemName);
    itemFiles[itemName] = itemFile;
  }
  return itemFiles;
}

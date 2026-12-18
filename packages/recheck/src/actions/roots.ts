import * as path from 'path';

import { discoverMarkdownFiles } from '../core/files.js';
import { type ProjectRoot, resolvePathInProjectRoot } from '../core/project-root.js';

/** Accepts one path, several paths, or none (the current directory). */
export function toRoots(paths: string | string[]): string[] {
  const roots = Array.isArray(paths) ? paths : [paths];
  return roots.length > 0 ? roots : ['.'];
}

/**
 * Finds markdown files under every root. Each file is returned once, even if roots overlap.
 * A root that is outside the project root after symbolic links are followed is not walked, so
 * the names of the files there stay unknown.
 */
export async function discoverFilesForRoots(
  roots: string[],
  projectRoot: ProjectRoot
): Promise<{ files: string[]; pathsOutsideRoot: string[] }> {
  const seen = new Set<string>();
  const files: string[] = [];
  const pathsOutsideRoot: string[] = [];
  for (const root of roots) {
    if (resolvePathInProjectRoot(projectRoot, root).status === 'outside-root') {
      pathsOutsideRoot.push(root);
      continue;
    }
    for (const file of await discoverMarkdownFiles(root)) {
      const absolute = path.resolve(file);
      if (seen.has(absolute)) continue;
      seen.add(absolute);
      files.push(file);
    }
  }
  return { files, pathsOutsideRoot };
}

import * as fs from 'node:fs';
import * as path from 'node:path';

/** The folder that a run can read files in. */
export interface ProjectRoot {
  /** The absolute path of the folder, as the caller gave it. */
  path: string;
  /** The same folder with symbolic links followed. `undefined` when the folder does not exist. */
  realPath: string | undefined;
}

/**
 * Where a path is after symbolic links are followed. `missing` means that the path does not
 * exist, and that the place where it would be is inside the root.
 */
export type PathInProjectRoot =
  | { status: 'found'; realPath: string }
  | { status: 'missing' }
  | { status: 'outside-root' };

// The operating system refuses a path with more symbolic links than about this number.
const MAX_SYMBOLIC_LINKS = 32;

// The text of a symbolic link on Windows can use the two separators.
const LINK_TEXT_SEPARATOR = path.sep === '\\' ? /[\\/]/ : '/';

/**
 * The path from `folder` down to `absolutePath`, or `undefined` when `absolutePath` is not
 * `folder` itself or below it. Compares the text of the two paths: follows no links.
 */
function relativePathBelow(folder: string, absolutePath: string): string | undefined {
  const relative = path.relative(folder, absolutePath);
  const isOutside =
    relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative);
  return isOutside ? undefined : relative;
}

/**
 * The path from the root down to `absolutePath`, or `undefined` when `absolutePath` is not inside
 * the root. Compares the text of the path with the root as the caller gave it and with its real
 * path, because a path can use one or the other.
 */
export function pathFromRoot(root: ProjectRoot, absolutePath: string): string | undefined {
  const fromGivenPath = relativePathBelow(root.path, absolutePath);
  if (fromGivenPath !== undefined || root.realPath === undefined) return fromGivenPath;
  return relativePathBelow(root.realPath, absolutePath);
}

/**
 * Finds the part of `absolutePath` that is `realFolder` under a second name, for example through
 * a linked folder above it. Returns `undefined` when no part of the path is that folder.
 */
function secondNameOfFolder(realFolder: string, absolutePath: string): string | undefined {
  let candidate = absolutePath;
  while (true) {
    let realCandidate: string | undefined;
    try {
      realCandidate = fs.realpathSync.native(candidate);
    } catch {
      realCandidate = undefined;
    }
    if (realCandidate === realFolder) return candidate;
    const parent = path.dirname(candidate);
    if (parent === candidate) return undefined;
    candidate = parent;
  }
}

/** Returns the root with its real path. */
export function resolveProjectRoot(root: string): ProjectRoot {
  const resolvedRoot = path.resolve(root);
  try {
    return { path: resolvedRoot, realPath: fs.realpathSync.native(resolvedRoot) };
  } catch {
    return { path: resolvedRoot, realPath: undefined };
  }
}

/**
 * Returns the project root of a run when the caller names none: the folder of the config file.
 * When a linted path is outside that folder, the root is the closest folder that holds the config
 * folder and every linted path.
 *
 * A linted path is inside the config folder by its text. A symbolic link below the config folder
 * does not make the root wider, and a linked folder above it does not put the path outside.
 */
export function projectRootFor(configDir: string, lintedPaths: string[]): string {
  const configFolder = resolveProjectRoot(configDir);
  let root = configFolder.path;
  let secondName: string | undefined;
  for (const lintedPath of lintedPaths) {
    const resolvedPath = path.resolve(lintedPath);
    if (pathFromRoot(configFolder, resolvedPath) !== undefined) continue;
    if (configFolder.realPath !== undefined) {
      const nameInPath = secondNameOfFolder(configFolder.realPath, resolvedPath);
      if (nameInPath !== undefined) {
        secondName = secondName ?? nameInPath;
        continue;
      }
    }
    while (relativePathBelow(root, resolvedPath) === undefined) {
      const parent = path.dirname(root);
      // The top of the file system: the path is on a different drive.
      if (parent === root) break;
      root = parent;
    }
  }
  // The linted paths use the second name, and the paths of the config use the real path.
  if (root === configFolder.path && secondName !== undefined) return secondName;
  return root;
}

/** Whether the text of `absolutePath` starts with `folder`. Resolves no `..` part. */
function startsWithFolder(absolutePath: string, folder: string): boolean {
  const folderWithSeparator = folder.endsWith(path.sep) ? folder : folder + path.sep;
  return absolutePath === folder || absolutePath.startsWith(folderWithSeparator);
}

/**
 * Follows a path from the real root, one part at a time, as the operating system does: the parts
 * of the text of a symbolic link replace the link. Each file system call is on an entry of a real
 * folder inside the root, so the result does not depend on what is outside the root.
 */
function followPathFromRoot(
  root: { path: string; realPath: string },
  relativePath: string
): PathInProjectRoot {
  // The parts to follow, the next part last.
  const pendingParts = relativePath.split(path.sep).reverse();
  // A real path inside the root: no part of it is a symbolic link.
  let currentPath = root.realPath;
  let followedLinks = 0;
  while (pendingParts.length > 0) {
    const part = pendingParts.pop();
    if (part === undefined || part === '' || part === '.') continue;
    if (part === '..') {
      // Only the text of a symbolic link has this part. At the top of the file system it stays.
      const parent = path.dirname(currentPath);
      if (currentPath === root.realPath && parent !== currentPath) {
        return { status: 'outside-root' };
      }
      currentPath = parent;
      continue;
    }

    const partPath = path.join(currentPath, part);
    let partStats: fs.Stats | undefined;
    try {
      partStats = fs.lstatSync(partPath, { throwIfNoEntry: false });
    } catch {
      // For example, `currentPath` is a file and not a folder.
      return { status: 'missing' };
    }
    if (partStats === undefined) return { status: 'missing' };
    if (!partStats.isSymbolicLink()) {
      currentPath = partPath;
      continue;
    }

    // A loop of symbolic links has no end.
    followedLinks++;
    if (followedLinks > MAX_SYMBOLIC_LINKS) return { status: 'missing' };
    let linkText = fs.readlinkSync(partPath);
    if (path.isAbsolute(linkText)) {
      // An absolute link continues from the root, and only when its text starts with the root.
      let textBelowRoot: string | undefined;
      for (const rootName of [root.path, root.realPath]) {
        if (startsWithFolder(linkText, rootName)) {
          textBelowRoot = linkText.slice(rootName.length);
          break;
        }
      }
      if (textBelowRoot === undefined) return { status: 'outside-root' };
      linkText = textBelowRoot;
      currentPath = root.realPath;
    }
    pendingParts.push(...linkText.split(LINK_TEXT_SEPARATOR).reverse());
  }
  return { status: 'found', realPath: currentPath };
}

/**
 * Resolves a path that comes from a config file, a document or the command line, and follows
 * symbolic links. A path that leaves the root gets `outside-root`, whether a file exists there or
 * not, so a caller cannot learn from the result what is outside the root.
 */
export function resolvePathInProjectRoot(root: ProjectRoot, targetPath: string): PathInProjectRoot {
  const absolutePath = path.resolve(targetPath);
  const relativePath = pathFromRoot(root, absolutePath);
  if (relativePath === undefined) return { status: 'outside-root' };
  // In a root that does not exist, no path exists.
  if (root.realPath === undefined) return { status: 'missing' };

  return followPathFromRoot({ path: root.path, realPath: root.realPath }, relativePath);
}

/**
 * Reads a file. Throws when the file is outside the root after symbolic links are followed, so
 * the content of such a file never reaches a rule, a finding or an error message.
 */
export async function readFileInProjectRoot(root: ProjectRoot, filePath: string): Promise<string> {
  const located = resolvePathInProjectRoot(root, filePath);
  if (located.status === 'outside-root') {
    throw new Error(`the file is outside the project root "${root.path}"`);
  }
  // A missing file gives the error of the file system.
  return fs.promises.readFile(
    located.status === 'found' ? located.realPath : path.resolve(filePath),
    'utf8'
  );
}

/**
 * Writes a file to the place that `readFileInProjectRoot` reads it from. Throws when that place
 * is outside the root after symbolic links are followed.
 */
export async function writeFileInProjectRoot(
  root: ProjectRoot,
  filePath: string,
  content: string
): Promise<void> {
  const located = resolvePathInProjectRoot(root, filePath);
  if (located.status === 'outside-root') {
    throw new Error(`the file is outside the project root "${root.path}"`);
  }
  await fs.promises.writeFile(
    located.status === 'found' ? located.realPath : path.resolve(filePath),
    content,
    'utf8'
  );
}

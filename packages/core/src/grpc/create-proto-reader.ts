import * as path from 'node:path';

import { isAbsoluteUrl } from '../ref-utils.js';
import { ResolveError, type BaseResolver, type Source } from '../resolve.js';

export type ProtoReader = {
  /** Path of the entry file. All paths are relative to the folder that contains every import path. */
  entry: string;
  importPaths: string[];
  /** Returns `undefined` when the file does not load. */
  read: (file: string) => Promise<string | undefined>;
  /** Why a file did not load, by path. A file that does not exist is not here. */
  loadErrors: Map<string, string>;
};

export function createProtoReader({
  source,
  importPaths,
  baseFolder,
  resolver,
}: {
  source: Source;
  importPaths: string[];
  /** The folder that `importPaths` are relative to. A remote entry uses the folder of its URL instead. */
  baseFolder: string;
  resolver: BaseResolver;
}): ProtoReader {
  const layout = getProtoLayout(source.absoluteRef, importPaths, baseFolder);
  const loadErrors = new Map<string, string>();

  return {
    entry: layout.entry,
    importPaths: layout.importPaths,
    loadErrors,
    read: async (file) => {
      if (file === layout.entry) {
        return source.body;
      }
      // With `./`, an import such as `file:/secret.proto` stays a path on the server of the entry file.
      // The query of the entry URL stays, because it can hold a token or a branch.
      // `path.resolve` keeps a path on another Windows drive.
      const ref = isAbsoluteUrl(layout.root)
        ? new URL(`./${file}${new URL(source.absoluteRef).search}`, layout.root).href
        : path.resolve(layout.root, file);
      try {
        return (await resolver.loadExternalRef(ref)).body;
      } catch (error) {
        if (!(error instanceof Error)) throw error;
        if (!(error instanceof ResolveError && isNotFound(error))) {
          loadErrors.set(file, error.message);
        }
        return undefined;
      }
    },
  };
}

function isNotFound({ originalError }: ResolveError): boolean {
  return (
    ('code' in originalError && originalError.code === 'ENOENT') ||
    ('status' in originalError && originalError.status === 404)
  );
}

function getProtoLayout(
  entryRef: string,
  importPaths: string[],
  baseFolder: string
): { root: string; entry: string; importPaths: string[] } {
  const url = isAbsoluteUrl(entryRef) ? new URL(entryRef) : undefined;
  const paths = url ? path.posix : path;
  const entry = url ? url.pathname : entryRef;
  const base = url ? paths.dirname(entry) : baseFolder;
  const importFolders = importPaths.map((folder) => paths.resolve(base, folder));
  const folders = [paths.dirname(entry), ...importFolders];
  let root = base;
  while (folders.some((folder) => isOutside(paths, root, folder)) && paths.dirname(root) !== root) {
    root = paths.dirname(root);
  }
  const fromRoot = (target: string) => paths.relative(root, target).split(paths.sep).join('/');
  return {
    root: url ? new URL(paths.join(root, '/'), url).href : root,
    entry: fromRoot(entry),
    // The root is the last import path, so an import can also be relative to it.
    importPaths: [...importFolders.map(fromRoot), ''],
  };
}

function isOutside(paths: typeof path, folder: string, target: string): boolean {
  const fromFolder = paths.relative(folder, target);
  return (
    fromFolder === '..' || fromFolder.startsWith(`..${paths.sep}`) || paths.isAbsolute(fromFolder)
  );
}

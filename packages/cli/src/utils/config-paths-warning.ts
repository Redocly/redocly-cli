import { rewriteIconSrcPaths } from '@redocly/config';
import {
  ConfigTypes,
  getUriReferenceKind,
  isAbsoluteUrl,
  isPlainObject,
  isRef,
  isString,
  logger,
  normalizeTypes,
  normalizeVisitors,
  walkDocument,
  type Config,
  type UserContext,
} from '@redocly/openapi-core';
import { dirname, isAbsolute, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

export function warnAboutConfigPaths(config: Config) {
  const files = findFilesWithMovedPaths(config);
  if (!files.size) {
    return;
  }
  logger.warn(
    '[WARNING] Paths in a config file included with $ref are now resolved from the folder of that file, not from the folder of the root config file.\n' +
      `Check the paths in: ${[...files].join(', ')}\n` +
      'Learn more: https://redocly.com/docs/cli/configuration#split-up-the-configuration-file\n\n'
  );
}

// the local files in another folder than the root config that hold a relative path in a field
// marked as a path: the config bundler in core rewrites those paths
// (a file listed in `extends` is not a `$ref`: its paths are read as before)
function findFilesWithMovedPaths({ document, resolvedRefMap }: Config): Set<string> {
  const files = new Set<string>();
  if (!document || !resolvedRefMap) {
    return files;
  }
  const rootDir = dirname(document.source.absoluteRef);
  const checkFields = (node: unknown, ctx: UserContext) => {
    if (!isPlainObject(node)) {
      return;
    }
    for (const field of Object.keys(node)) {
      const { node: value, location } = isRef(node[field])
        ? ctx.resolve(node[field])
        : { node: node[field], location: ctx.location };
      const property = ctx.type.properties[field] ?? ctx.type.additionalProperties;
      const kind = getUriReferenceKind(
        typeof property === 'function' ? property(value, field) : property
      );
      const sourceRef = location?.source.absoluteRef;
      const file = sourceRef?.startsWith('file://') ? fileURLToPath(sourceRef) : sourceRef;
      if (
        kind &&
        file &&
        !isAbsoluteUrl(file) &&
        dirname(file) !== rootDir &&
        hasRelativePath(value, kind)
      ) {
        files.add(relative(process.cwd(), file));
      }
    }
  };
  const types = normalizeTypes(ConfigTypes);
  walkDocument({
    document,
    rootType: types.ConfigRoot,
    normalizedVisitors: normalizeVisitors(
      [
        {
          severity: 'warn',
          ruleId: 'config-paths-warning',
          // `ref` sees the fields next to a `$ref`
          visitor: { ref: { enter: checkFields }, any: { enter: checkFields } },
        },
      ],
      types
    ),
    resolvedRefMap,
    ctx: { problems: [], specVersion: 'config', visitorsData: {} },
  });
  return files;
}

// the values the config bundler in core skips are not relative paths
function hasRelativePath(value: unknown, kind: 'uri-reference' | 'icon-src'): boolean {
  const isRelativePath = (item: unknown) =>
    isString(item) &&
    item !== '' &&
    !isAbsoluteUrl(item) &&
    !isAbsolute(item) &&
    !item.startsWith('{{');
  if (kind === 'uri-reference') {
    return [value].flat().some(isRelativePath);
  }
  let found = false;
  if (isString(value)) {
    // reads the image paths, not the icon names
    rewriteIconSrcPaths(value, (src) => {
      found ||= isRelativePath(src);
      return src;
    });
  }
  return found;
}

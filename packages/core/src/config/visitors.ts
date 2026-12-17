import { CONFIG_NODE_TYPE_NAMES, rewriteIconSrcPaths } from '@redocly/config';
import * as path from 'node:path';
import * as url from 'node:url';

import { isAbsoluteUrl, isFileUrl, isRef, replaceRef } from '../ref-utils.js';
import { getUriReferenceKind } from '../types/index.js';
import { NormalizedConfigTypes } from '../types/redocly-yaml.js';
import type { OasRef } from '../typings/openapi.js';
import { getOwn } from '../utils/get-own.js';
import { isPlainObject } from '../utils/is-plain-object.js';
import { isString } from '../utils/is-string.js';
import { slash } from '../utils/slash.js';
import { normalizeVisitors } from '../visitors.js';
import type { ResolveResult, UserContext } from '../walk.js';
import { bundleExtends } from './bundle-extends.js';
import { preResolvePluginPath, type PluginResolveInfo } from './config-resolvers.js';
import { CONFIG_BUNDLER_VISITOR_ID, PLUGINS_COLLECTOR_VISITOR_ID } from './constants.js';
import type { Plugin } from './types.js';

export type PluginsCollectorVisitorData = {
  plugins: (PluginResolveInfo | Plugin)[];
  rootConfigDir: string;
};

function collectorHandleNode(node: unknown, ctx: UserContext) {
  if (isPlainObject(node) && Array.isArray(node.plugins)) {
    const { plugins, rootConfigDir } = ctx.getVisitorData() as PluginsCollectorVisitorData;
    plugins.push(
      ...node.plugins.map((p: string | Plugin) => {
        return preResolvePluginPath(
          p,
          ctx.location.source.absoluteRef.replace(/^file:\/\//, ''), // remove file URL prefix for OpenAPI language server
          rootConfigDir
        );
      })
    );
  }
}

export const pluginsCollectorVisitor = normalizeVisitors(
  [
    {
      severity: 'error',
      ruleId: PLUGINS_COLLECTOR_VISITOR_ID,
      visitor: {
        ref: {},
        ConfigGovernance: {
          leave(node: unknown, ctx: UserContext) {
            collectorHandleNode(node, ctx);
          },
        },
        ConfigApisProperties: {
          leave(node: unknown, ctx: UserContext) {
            collectorHandleNode(node, ctx);
          },
        },
        [CONFIG_NODE_TYPE_NAMES.ScorecardClassicLevel]: {
          leave(node: unknown, ctx: UserContext) {
            collectorHandleNode(node, ctx);
          },
        },
        ConfigRoot: {
          leave(node: unknown, ctx: UserContext) {
            collectorHandleNode(node, ctx);
          },
        },
      },
    },
  ],
  NormalizedConfigTypes
);

export type ConfigBundlerVisitorData = {
  plugins: Plugin[];
  skipPluginEval?: boolean;
  rootRef: string;
  // the nodes whose paths are rewritten: a node is visited once per node type it is reached as
  rewrittenNodes: WeakSet<object>;
};

function bundlerHandleNode(node: unknown, ctx: UserContext) {
  if (isPlainObject(node) && node.extends) {
    const { plugins, skipPluginEval } = ctx.getVisitorData() as ConfigBundlerVisitorData;
    if (skipPluginEval) {
      // `extends` may reference plugin presets, which are unknown when plugin code is not evaluated.
      return;
    }
    const bundled = bundleExtends({ node, ctx, plugins });
    Object.assign(node, bundled);
    delete node.extends;
  }
}

function rewritePaths(value: unknown, dir: string, kind: 'uri-reference' | 'icon-src') {
  const rewritePath = <T>(item: T) => {
    if (
      !isString(item) ||
      !item ||
      isAbsoluteUrl(item) ||
      path.isAbsolute(item) ||
      item.startsWith('{{')
    ) {
      return item;
    }
    return slash(path.join(dir, item));
  };
  if (kind === 'icon-src') {
    return isString(value) ? rewriteIconSrcPaths(value, rewritePath) : value;
  }
  return Array.isArray(value) ? value.map(rewritePath) : rewritePath(value);
}

// the folder of a local referenced config file, relative to the root config folder
// (absolute when the root config has no file); undefined for the root config and for remote files
function getReferencedLocalDir(sourceRef: string, rootRef: string): string | undefined {
  const toFilePath = (ref: string) => (isFileUrl(ref) ? url.fileURLToPath(ref) : ref);
  const sourcePath = toFilePath(sourceRef);
  if (sourceRef === rootRef || isAbsoluteUrl(sourcePath)) {
    return undefined;
  }
  if (!rootRef) {
    return path.dirname(sourcePath);
  }
  return path.relative(path.dirname(toFilePath(rootRef)), path.dirname(sourcePath));
}

// every reader of the config resolves paths from the root config folder, so a path from a referenced
// file is rewritten relative to that folder
function rewriteUriReferenceProperties(node: unknown, ctx: UserContext) {
  const { rewrittenNodes, rootRef } = ctx.getVisitorData() as ConfigBundlerVisitorData;
  const { properties, additionalProperties } = ctx.type;
  if (!isPlainObject(node) || rewrittenNodes.has(node)) {
    return;
  }
  for (const field of Object.keys(node)) {
    // a `$ref` on the path field itself: the value is written in the referenced file
    const { node: value, location } = isRef(node[field])
      ? ctx.resolve(node[field])
      : { node: node[field], location: ctx.location };
    const property = getOwn(properties, field) ?? additionalProperties;
    // the type of a `oneOf` property is known only with its value
    const kind = getUriReferenceKind(
      typeof property === 'function' ? property(value, field) : property
    );
    if (!kind) {
      continue;
    }
    rewrittenNodes.add(node);
    const sourceDir = location && getReferencedLocalDir(location.source.absoluteRef, rootRef);
    if (value !== undefined && sourceDir !== undefined) {
      node[field] = rewritePaths(value, sourceDir, kind);
    }
  }
}

// the option of a built-in decorator whose values are file paths
const decoratorFilesOption: Record<string, string> = {
  'info-description-override': 'filePath',
  'tag-description-override': 'tagNames',
  'operation-description-override': 'operationIds',
  'media-type-examples-override': 'operationIds',
};

// the walker does not enter the options of a decorator, so a `$ref` in them is followed here
function rewriteFilePaths(
  node: Record<string, unknown>,
  fields: string[],
  sourceRef: string,
  ctx: UserContext
) {
  const { rewrittenNodes, rootRef } = ctx.getVisitorData() as ConfigBundlerVisitorData;
  if (rewrittenNodes.has(node)) {
    return;
  }
  rewrittenNodes.add(node);
  for (const field of fields) {
    if (field === '$ref') {
      continue;
    }
    const written = node[field];
    const resolved = isRef(written) ? ctx.resolve(written, sourceRef) : undefined;
    const value = resolved ? resolved.node : written;
    const valueRef = resolved?.location?.source.absoluteRef ?? sourceRef;
    const sourceDir = getReferencedLocalDir(valueRef, rootRef);
    if (isString(value) && sourceDir !== undefined) {
      node[field] = rewritePaths(value, sourceDir, 'uri-reference');
    } else if (isPlainObject(value)) {
      rewriteFilePaths(value, Object.keys(value), valueRef, ctx);
    }
    if (resolved && isPlainObject(written)) {
      // the keys written next to the `$ref` belong to the file of the `$ref`
      rewriteFilePaths(written, Object.keys(written), sourceRef, ctx);
    }
  }
}

function rewriteDecoratorFiles(node: unknown, ctx: UserContext) {
  const option = getOwn(decoratorFilesOption, String(ctx.key));
  if (option && isPlainObject(node)) {
    rewriteFilePaths(node, [option], ctx.location.source.absoluteRef, ctx);
  }
}

export const configBundlerVisitor = normalizeVisitors(
  [
    {
      severity: 'error',
      ruleId: CONFIG_BUNDLER_VISITOR_ID,
      visitor: {
        ref: {
          enter(node: OasRef, ctx: UserContext) {
            // the fields written next to the `$ref` belong to the file of the `$ref`
            rewriteUriReferenceProperties(node, ctx);
          },
          leave(node: OasRef, ctx: UserContext, resolved: ResolveResult<any>) {
            replaceRef(node, resolved, ctx);
          },
        },
        any: {
          // on enter: a `$ref` on a path field is still in place, with the file of its value
          enter(node: unknown, ctx: UserContext) {
            rewriteUriReferenceProperties(node, ctx);
          },
        },
        BuiltinDecorator: {
          enter(node: unknown, ctx: UserContext) {
            rewriteDecoratorFiles(node, ctx);
          },
        },
        BuiltinPreprocessor: {
          enter(node: unknown, ctx: UserContext) {
            rewriteDecoratorFiles(node, ctx);
          },
        },
        ConfigGovernance: {
          leave(node: unknown, ctx: UserContext) {
            bundlerHandleNode(node, ctx);
          },
        },
        ConfigApisProperties: {
          leave(node: unknown, ctx: UserContext) {
            // ignore extends from root config if defined in the current node
            bundlerHandleNode(node, ctx);
          },
        },
        [CONFIG_NODE_TYPE_NAMES.ScorecardClassicLevel]: {
          leave(node: unknown, ctx: UserContext) {
            bundlerHandleNode(node, ctx);
          },
        },
        ConfigRoot: {
          leave(node: unknown, ctx: UserContext) {
            bundlerHandleNode(node, ctx);
          },
        },
      },
    },
  ],
  NormalizedConfigTypes
);

import {
  BaseResolver,
  bundle,
  type CollectSpecData,
  type Config,
  detectSpec,
  getMajorSpecVersion,
  HandledError,
  isAbsoluteUrl,
  isGraphqlRef,
  isProtoRef,
  logger,
  ResolveError,
  type SpecMajorVersion,
} from '@redocly/openapi-core';
import { cyan } from 'colorette';
import { writeFileSync } from 'node:fs';
import * as path from 'node:path';
import { performance } from 'node:perf_hooks';
import { convertSwagger2OpenAPI, parseProto } from 'redoc';

import { renderBanner } from '../../utils/banner.js';
import {
  createParentDirectory,
  getExecutionTime,
  getFallbackApisOrExit,
  handleError,
} from '../../utils/miscellaneous.js';
import { redocVersion } from '../../utils/package.js';
import { isTelemetryEnabled } from '../../utils/telemetry.js';
import type { CommandArgs } from '../../wrapper.js';
import type { BuildDocsArgv, SpecType } from './types.js';
import { getRedocOptions, getPageHTML } from './utils.js';

export const handlerBuildCommand = async ({
  argv,
  config,
  collectSpecData,
}: CommandArgs<BuildDocsArgv>) => {
  // Remove this banner in the first release after January 31, 2027.
  logger.info(
    renderBanner([
      'build-docs renders docs with Redoc 3.',
      'Theme options and custom templates may need updates.',
      `To keep the Redoc 2 output: ${cyan('npx @redocly/cli@v1-archive build-docs <api>')}`,
      `Learn more: ${cyan('https://redocly.com/redoc-ce')}`,
    ])
  );

  const startedAt = performance.now();

  const [{ path: pathToApi, alias }] = await getFallbackApisOrExit([argv.api], config);

  const apiRef = isAbsoluteUrl(pathToApi) ? pathToApi : path.resolve(pathToApi);
  const aliasConfig = config.forAlias(alias);
  const grpcOptions = isProtoRef(apiRef)
    ? getRedocOptions(argv.grpc, aliasConfig, 'grpc')
    : undefined;
  const { definition, specType } = await (
    grpcOptions
      ? loadProtoDefinition(apiRef, grpcOptions.importPaths, aliasConfig, collectSpecData)
      : loadDefinition(apiRef, aliasConfig, collectSpecData)
  ).catch((error) => handleError(error, apiRef));
  for (const optionsKey of ['openapi', 'asyncapi', 'graphql', 'grpc'] as const) {
    if (optionsKey !== specType && argv[optionsKey] !== undefined) {
      logger.warn(
        `Ignoring --${optionsKey} because this API description uses --${specType} options.\n`
      );
    }
  }
  const { importPaths: _importPaths, ...redocOptions } =
    grpcOptions ?? getRedocOptions(argv[specType], aliasConfig, specType);

  const options = {
    output: argv.o,
    title: argv.title,
    templateFileName: argv.template,
    templateOptions: argv.templateOptions || {},
    redocOptions,
    redocVersion,
    disableTelemetry: !isTelemetryEnabled(config),
    inlineBundle: argv.inlineBundle,
  };

  const pageHTML = await getPageHTML(definition, options, argv.config);

  createParentDirectory(options.output);
  writeFileSync(options.output, pageHTML);
  const sizeInKiB = Math.ceil(Buffer.byteLength(pageHTML) / 1024);
  const elapsed = getExecutionTime(startedAt);
  logger.info(
    `\n🎉 bundled successfully in: ${options.output} (${sizeInKiB} KiB) [⏱ ${elapsed}].\n`
  );
};

const unsupportedSpecNames: Partial<Record<SpecMajorVersion, string>> = {
  arazzo1: 'Arazzo',
  arazzo1_1: 'Arazzo',
  overlay1: 'Overlay',
  openrpc1: 'OpenRPC',
};

async function loadDefinition(
  apiRef: string,
  config: Config,
  collectSpecData?: CollectSpecData
): Promise<{ definition: Record<string, unknown> | string; specType: SpecType }> {
  if (isGraphqlRef(apiRef)) {
    const resolver = new BaseResolver(config.resolve);
    const source = await resolver.loadExternalRef(apiRef);
    const definition = resolver.parseDocument(source, true).parsed as string;
    collectSpecData?.({ source });
    return { definition, specType: 'graphql' };
  }

  const { bundle: bundleResult } = await bundle({ ref: apiRef, config, collectSpecData });
  const parsed = bundleResult.parsed as Record<string, unknown>;
  const specVersion = getMajorSpecVersion(detectSpec(parsed));

  switch (specVersion) {
    case 'oas2':
      return { definition: await convertSwagger2OpenAPI(parsed), specType: 'openapi' };
    case 'oas3':
      return { definition: parsed, specType: 'openapi' };
    case 'async2':
    case 'async3':
      return { definition: parsed, specType: 'asyncapi' };
    default:
      throw new HandledError(
        `build-docs renders OpenAPI, AsyncAPI, GraphQL, and gRPC. This file is ${unsupportedSpecNames[specVersion] ?? specVersion}.`
      );
  }
}

async function loadProtoDefinition(
  apiRef: string,
  importPaths: unknown,
  config: Config,
  collectSpecData?: CollectSpecData
): Promise<{ definition: Record<string, unknown>; specType: SpecType }> {
  const folders = [importPaths ?? []].flat();
  if (!folders.every((folder): folder is string => typeof folder === 'string')) {
    throw new HandledError(
      `Expected grpc.importPaths to be a string or an array of strings, got: ${JSON.stringify(importPaths)}`
    );
  }
  const layout = protoLayout(apiRef, folders, config.configPath);
  const resolver = new BaseResolver(config.resolve);
  const missing: string[] = [];
  const loadErrors = new Map<string, string>();
  const definition = await parseProto({
    entry: layout.entry,
    importPaths: [...layout.importPaths, ''],
    read: async (file) => {
      if (file === layout.entry) {
        const source = await resolver.loadExternalRef(apiRef);
        collectSpecData?.({ source });
        return source.body;
      }
      const ref = isAbsoluteUrl(layout.root)
        ? new URL(file, layout.root).href
        : path.join(layout.root, file);
      return resolver.loadExternalRef(ref).then(
        (source) => source.body,
        (error: ResolveError) => {
          if ((error.originalError as NodeJS.ErrnoException).code !== 'ENOENT') {
            loadErrors.set(file, error.message);
          }
          return undefined;
        }
      );
    },
    onMissingImport: ({ message, searched }) =>
      missing.push(
        [message, ...searched.flatMap((file) => loadErrors.get(file) ?? [])].join('\n    - ')
      ),
    onAmbiguousImport: ({ message }) => logger.warn(`${message}\n`),
  }).catch((error: Error) => {
    throw error instanceof ResolveError
      ? error
      : new HandledError(`Failed to parse API description at ${apiRef}:\n\n  - ${error.message}`);
  });
  if (missing.length > 0) {
    throw new HandledError(
      `Failed to resolve the imports of ${apiRef}:\n\n  - ${missing.join('\n  - ')}\n\n` +
        `Add the folder that contains each import to grpc.importPaths in redocly.yaml.`
    );
  }
  return { definition, specType: 'grpc' };
}

function protoLayout(
  apiRef: string,
  importPaths: string[],
  configPath?: string
): { root: string; entry: string; importPaths: string[] } {
  const url = isAbsoluteUrl(apiRef) ? new URL(apiRef) : undefined;
  const paths = url ? path.posix : path;
  const entry = url ? url.pathname : apiRef;
  const base = url
    ? path.posix.dirname(url.pathname)
    : configPath
      ? path.dirname(path.resolve(configPath))
      : process.cwd();
  const folders = [
    paths.dirname(entry),
    ...importPaths.map((folder) => paths.resolve(base, folder)),
  ];
  let root = base;
  while (folders.some((folder) => isOutside(paths, root, folder)) && paths.dirname(root) !== root) {
    root = paths.dirname(root);
  }
  const fromRoot = (target: string) => paths.relative(root, target).split(paths.sep).join('/');
  return {
    root: url ? new URL(path.posix.join(root, '/'), url).href : root,
    entry: fromRoot(entry),
    importPaths: folders.slice(1).map(fromRoot),
  };
}

function isOutside(paths: typeof path, folder: string, target: string): boolean {
  const fromFolder = paths.relative(folder, target);
  return (
    fromFolder === '..' || fromFolder.startsWith(`..${paths.sep}`) || paths.isAbsolute(fromFolder)
  );
}

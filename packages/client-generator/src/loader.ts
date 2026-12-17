import {
  BaseResolver,
  bundle,
  createConfig,
  detectSpec,
  getMajorSpecVersion,
  getTypes,
  initRules,
  lintDocument,
  normalizeTypes,
  normalizeVisitors,
  resolveDocument,
  walkDocument,
  type CollectSpecData,
  type Config,
  type Document,
  type NormalizedProblem,
  type WalkContext,
} from '@redocly/openapi-core';

/** Checks the API description with the `struct` rule and bundles it. */
export async function loadSpec(
  api: string | Document,
  config?: Config,
  collectSpecData?: CollectSpecData
): Promise<{ document: Document; problems: NormalizedProblem[] }> {
  const apiConfig = config ?? (await createConfig({}));

  // `bundle()` runs no rules, and the IR builder trusts the shape that `struct` guarantees.
  const structProblems = await checkStruct(api, apiConfig);

  const { bundle: document, problems: bundleProblems } = await bundle({
    ...(typeof api === 'string' ? { ref: api } : { doc: api }),
    config: apiConfig,
    collectSpecData,
  });

  // The user's ignore file governs `redocly lint`: here an error that it lists still stops the run.
  const problems = [...bundleProblems, ...structProblems].map((problem) => ({
    ...problem,
    ignored: false,
  }));

  return { document, problems };
}

/**
 * The problems that the `struct` rule reports for the description after the preprocessors and
 * decorators of `config`, with their places in the source files.
 */
async function checkStruct(api: string | Document, config: Config): Promise<NormalizedProblem[]> {
  // The walks change the description, and `bundle()` applies the preprocessors and decorators
  // itself. The check has its own resolver and its own copy, so nothing is applied twice.
  const externalRefResolver = new BaseResolver(config.resolve);
  const document =
    typeof api === 'string'
      ? await externalRefResolver.resolveDocument(null, api, true)
      : { ...api, parsed: structuredClone(api.parsed) };

  if (document instanceof Error) {
    throw document;
  }

  const specVersion = detectSpec(document.parsed);
  const rules = config.getRulesForSpecVersion(getMajorSpecVersion(specVersion));
  const passes = (['preprocessors', 'decorators'] as const)
    .map((kind) => initRules(rules, config, kind, specVersion))
    .filter((visitors) => visitors.length > 0);

  if (passes.length > 0) {
    const types = normalizeTypes(config.extendTypes(getTypes(specVersion), specVersion), config);
    const ctx: WalkContext = { problems: [], specVersion, config, visitorsData: {} };
    for (const visitors of passes) {
      walkDocument({
        document,
        rootType: types.Root,
        normalizedVisitors: normalizeVisitors(visitors, types),
        resolvedRefMap: await resolveDocument({
          rootDocument: document,
          rootType: types.Root,
          externalRefResolver,
        }),
        ctx,
      });
    }
  }

  return lintDocument({
    document,
    externalRefResolver,
    config: await createConfig({ rules: { struct: 'error' } }),
  });
}

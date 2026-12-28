import {
  BaseResolver,
  bundle,
  createConfig,
  lintDocument,
  type Document,
  type NormalizedProblem,
} from '@redocly/openapi-core';

/** Checks the API description with the `struct` rule and bundles it. */
export async function loadSpec(
  api: Document
): Promise<{ document: Document; problems: NormalizedProblem[] }> {
  const config = await createConfig({ rules: { struct: 'error' } });
  const externalRefResolver = new BaseResolver(config.resolve);

  // `bundle()` runs no rules, and the IR builder trusts the shape that `struct` guarantees.
  const structProblems = await lintDocument({ document: api, externalRefResolver, config });

  // A schema of another file gets its name in the bundled description.
  const { bundle: document, problems: bundleProblems } = await bundle({
    doc: api,
    config,
    externalRefResolver,
  });

  return { document, problems: [...bundleProblems, ...structProblems] };
}

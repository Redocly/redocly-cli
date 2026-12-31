import {
  BaseResolver,
  bundle,
  createConfig,
  detectSpec,
  formatProblems,
  getTotals,
  HandledError,
  isAbsoluteUrl,
  isEmptyObject,
  isFileUrl,
  isPlainObject,
  isRefWithSiblings,
  lintDocument,
  logger,
  Source,
  type Document,
  type NormalizedProblem,
  type Oas3Definition,
  type Oas3Link,
  type Oas3MediaType,
  type Oas3Visitor,
  type OasRef,
  type UserContext,
} from '@redocly/openapi-core';
import { statSync } from 'node:fs';
import { resolve } from 'node:path';

import {
  dumpBundle,
  getAndValidateFileExtension,
  getFallbackApisOrExit,
  handleError,
  printExecutionTime,
  saveFile,
  sortTopLevelKeys,
} from '../../utils/miscellaneous.js';
import type { CommandArgs } from '../../wrapper.js';
import { parseJsonBodyIfPresent } from '../drift/utils/http.js';
import type { AnyOas3Definition } from '../join/types.js';
import { mergeDescriptions } from './merge-descriptions.js';

export type MergeArgv = {
  base: string;
  supplement: string;
  output?: string;
};

export async function handleMerge({ argv, config, collectSpecData }: CommandArgs<MergeArgv>) {
  const startedAt = performance.now();
  const { output } = argv;
  if (output !== undefined && (typeof output !== 'string' || !output.trim())) {
    throw new HandledError('Provide one output file.');
  }

  // As in join, resolve references without applying the project's decorators or preprocessors.
  const mergeConfig = await createConfig({
    rules: {
      struct: 'error',
      'no-unresolved-refs': 'error',
      'no-identical-paths': 'error',
      'operation-operationId-unique': 'error',
      'operation-parameters-unique': 'error',
      'path-parameters-defined': 'error',
    },
  });
  const targets = new WeakMap<OasRef, object>();
  const composedRefs = new WeakSet<OasRef>();
  const links: Oas3Link[] = [];

  async function load(api: string, supplement: boolean) {
    const inputs = await getFallbackApisOrExit([api], config);
    if (inputs.length !== 1) {
      throw new HandledError(`Expected one API description for ${api}.`);
    }
    const [{ path }] = inputs;
    const externalRefResolver = new BaseResolver(config.resolve);
    try {
      const document = await externalRefResolver.resolveDocument<AnyOas3Definition>(
        null,
        path,
        true
      );
      if (document instanceof Error) throw document;
      collectSpecData?.(document);
      const specVersion = detectSpec(document.parsed);
      if (specVersion !== 'oas3_0' && specVersion !== 'oas3_1' && specVersion !== 'oas3_2') {
        throw new HandledError(`Only OpenAPI 3.0, 3.1, and 3.2 are supported: ${path}.`);
      }

      checkProblems(await lintDocument({ document, config: mergeConfig, externalRefResolver }));

      // Collect targets during bundling so we don't resolve and walk each input again.
      const supplementRefs = new Map<OasRef, string>();
      const visitor: Oas3Visitor = {
        ref: {
          leave(ref, _ctx, { node, chain, location }) {
            if (isPlainObject(node)) {
              let target = node;
              for (const hop of chain?.toReversed() ?? []) {
                if (isPlainObject(hop.node)) target = { ...target, ...hop.node };
              }
              if (chain || isRefWithSiblings(ref)) {
                const { $ref: _ref, ...value } = { ...target, ...ref };
                target = value;
                if (!supplement) composedRefs.add(ref);
              }
              targets.set(ref, target);
            }
            if (supplement && location && ref.$ref?.startsWith('#')) {
              // Keep reference chains intact, but turn named anchors into pointers.
              supplementRefs.set(ref, ref.$ref.startsWith('#/') ? ref.$ref : location.pointer);
            }
          },
        },
      };
      if (supplement) {
        visitor.Schema = (schema) => {
          // Imported schemas must not shadow anchors in the base.
          if (isPlainObject(schema) && '$anchor' in schema) delete schema.$anchor;
        };
        // Discriminator mappings are strings, so the ref visitor doesn't see them.
        const qualify = (name: string) =>
          document.source.absoluteRef +
          (name.startsWith('#/') ? name : `#/components/schemas/${name}`);
        visitor.Discriminator = {
          leave(discriminator) {
            const { mapping, defaultMapping } = discriminator;
            if (mapping) {
              for (const key of Object.keys(mapping)) mapping[key] = qualify(mapping[key]);
            }
            if (defaultMapping) discriminator.defaultMapping = qualify(defaultMapping);
          },
        };
        visitor.MediaType = { leave: decodeJsonExamples };
        visitor.Link = (link) => {
          links.push(link);
        };
      }
      const bundleConfig = await createConfig({
        plugins: [{ id: 'merge', decorators: { oas3: { index: () => visitor } } }],
        decorators: { 'merge/index': 'on' },
      });
      const result = await bundle({ doc: document, config: bundleConfig, externalRefResolver });
      checkProblems(result.problems);
      if (output) checkOutputFile(output, result.fileDependencies);

      // Qualify local references after the bundler has finished rewriting them.
      // The final bundle imports only the components that survive the merge.
      for (const [ref, pointer] of supplementRefs) {
        ref.$ref = document.source.absoluteRef + pointer;
      }
      return { document, specVersion, externalRefResolver };
    } catch (error) {
      handleError(error, path);
    }
  }

  const base = await load(argv.base, false);
  const supplement = await load(argv.supplement, true);
  if (base.specVersion !== supplement.specVersion) {
    throw new HandledError('Both descriptions must use the same OpenAPI major and minor version.');
  }

  const parsed = mergeDescriptions(
    base.document.parsed,
    supplement.document.parsed,
    targets,
    links,
    composedRefs
  );
  const document: Document = {
    source: new Source(resolve(output || '<stdout>'), ''),
    parsed,
  };
  const { externalRefResolver } = supplement;
  const result = await bundle({ doc: document, config: mergeConfig, externalRefResolver });
  if (isEmptyObject(parsed.components)) delete parsed.components;
  const text = dumpBundle(
    // The sorter only looks at the root keys, which it orders alike for all OpenAPI 3 versions.
    sortTopLevelKeys(parsed as Oas3Definition),
    output ? getAndValidateFileExtension(output) : 'yaml'
  );
  document.source.body = text;
  checkProblems(result.problems);
  checkProblems(await lintDocument({ document, config: mergeConfig, externalRefResolver }));
  if (output) {
    try {
      saveFile(output, text);
    } catch (error) {
      handleError(error, output);
    }
  } else {
    logger.output(text);
  }
  printExecutionTime('merge', startedAt, output || 'stdout');
}

function checkOutputFile(output: string, inputs: Set<string>) {
  const file = statSync(output, { throwIfNoEntry: false });
  if (!file) return;
  for (const input of inputs) {
    if (isAbsoluteUrl(input) && !isFileUrl(input)) continue;
    const source = statSync(isFileUrl(input) ? new URL(input) : input);
    if (source.dev === file.dev && source.ino === file.ino) {
      throw new HandledError('Choose an output file different from the input files.');
    }
  }
}

// Some test generators serialize the recorded JSON body into a string.
function decodeJsonExamples(media: Oas3MediaType, { key, resolve }: UserContext) {
  const type = media.schema && resolve(media.schema).node?.type;
  const types = Array.isArray(type) ? type : [type];
  const allowsObject = types.includes('object');
  const allowsArray = types.includes('array');
  if ((!allowsObject && !allowsArray) || types.includes('string')) return;

  function decode(value: string) {
    const parsed = parseJsonBodyIfPresent(String(key), value);
    if (allowsObject && isPlainObject(parsed)) return parsed;
    if (allowsArray && Array.isArray(parsed)) return parsed;
    return value;
  }

  if (typeof media.example === 'string') media.example = decode(media.example);
  for (const example of Object.values(media.examples ?? {})) {
    const target = resolve(example).node;
    if (typeof target?.value === 'string') target.value = decode(target.value);
  }
}

function checkProblems(problems: NormalizedProblem[]) {
  const totals = getTotals(problems);
  formatProblems(problems, { totals });
  if (totals.errors) {
    throw new HandledError('Fix the errors above before merging the descriptions.');
  }
}

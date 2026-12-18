import * as fs from 'fs/promises';

import { validate } from './config/validate.js';
import { needsImageMetadata, loadImageMetadata, mapLimit } from './core/files.js';
import { resolveProjectRoot, projectRootFor, readFileInProjectRoot } from './core/project-root.js';
import { filterEnabledRules } from './core/rule-filters.js';
import { runRules, runRulesUntilStable, type FileInput } from './core/runner.js';
import type { MarkdocSchema } from './parser/markdoc/schema.js';
import type { Problem, RecheckConfig, NormalizedRule, Fix } from './types/index.js';

// How many files `lintFiles` reads at once. Higher values risk EMFILE on large repos.
const READ_CONCURRENCY = 16;

export { parseMarkdown, filterByTypes } from './parser/index.js';
export type { ParseOptions } from './parser/index.js';
export type { Token, TokenTree } from './parser/types.js';
export { extractScopes } from './scopes/extractor.js';
export type { ScopedSegment } from './scopes/types.js';
export { applyFixesToContent } from './core/auto-fix.js';
export type { ApplyFixesResult } from './core/auto-fix.js';
export type { Problem, Fix } from './types/problems.js';
export type { NormalizedRule, RecheckConfig, RecheckRules } from './types/rules.js';
export type { RuleSeverity } from './types/rules.js';
export type { ValidationError } from './types/validation.js';
export { resolveRecheckConfig } from './config/resolve.js';
export type {
  RecheckBlock,
  RecheckBlockInput,
  ResolvedRecheckConfig,
  ResolveResult,
} from './config/resolve.js';
// For callers that build their own `FileInput[]` and need image metadata like `lintFiles` loads.
export { needsImageMetadata, loadImageMetadata, MAX_IMAGE_REFS_PER_FILE } from './core/files.js';
// Lower-level entry points for callers that already have a `NormalizedRule[]`.
export { runRules, runRulesUntilStable } from './core/runner.js';
export type { FileInput, RunResult, RunnerOptions } from './core/runner.js';
export { computeTextStatistics, computeReadability } from './metrics/index.js';
export type { TextStatistics, ReadabilityFormula } from './metrics/index.js';
export { TECHNICAL_PROPER_NOUNS } from './data/proper-nouns.js';
export { runLint } from './actions/lint.js';
export type { LintOptions, LintRunReport, LintRunResult } from './actions/lint.js';
export type { EmbeddedInput } from './actions/embedded.js';
export { buildSummary, getBreakdownStats } from './core/summary.js';
export type { RuleBreakdown, Summary } from './types/reporting.js';
export { generateBaseline } from './actions/baseline.js';
export type { BaselineRunResult } from './actions/baseline.js';
export { runReadability } from './actions/readability.js';
export type {
  FileReadability,
  ReadabilityOptions,
  ReadabilityRunResult,
} from './actions/readability.js';
export { generateMarkdocSchema } from './actions/markdoc-schema.js';
export type { MarkdocSchemaOptions, MarkdocSchemaResult } from './actions/markdoc-schema.js';

async function normalizeConfig(
  config: RecheckConfig,
  configDir: string,
  root: string | undefined,
  warn?: (message: string) => void
) {
  const result = await validate(config, { configDir, root, warn });
  if (!result.isValid) {
    const messages = result.errors
      .map((error) => `${error.path ? `${error.path}: ` : ''}${error.message}`)
      .join('; ');
    throw new Error(`Invalid recheck configuration: ${messages}`);
  }
  // Rules with `severity: off` must not run, so they report nothing and apply no fixes.
  // `knownRuleNames` still includes them, so references to them are not treated as unknown.
  const { enabled } = filterEnabledRules(result.rules);
  return {
    rules: enabled,
    knownRuleNames: new Set(result.rules.map((rule) => rule.name)),
    markdoc: result.markdoc.enabled,
    markdocSchema: result.markdoc.schema,
  };
}

/**
 * Lints a markdown string. It does not read `opts.filePath`.
 *
 * The config can still name files to read: a `tagsFile`, a `schemaFile`, a `dictionary`, and the
 * link targets of `link-fragments` with `crossFile`. Their paths resolve from `opts.configDir`
 * (default `process.cwd()`), and they are read only inside `opts.root` (default `configDir`).
 * `opts.filePath` does not widen the root: with a path outside it, the links to other files are
 * not checked, and the result says so.
 *
 * `max-image-size` only works if you pass the `metadata` yourself. `opts.warn` receives config
 * warnings.
 */
export async function lintContent(
  content: string,
  config: RecheckConfig,
  opts?: {
    filePath?: string;
    metadata?: FileInput['metadata'];
    configDir?: string;
    root?: string;
    warn?: (message: string) => void;
  }
): Promise<Problem[]> {
  const configDir = opts?.configDir ?? process.cwd();
  const root = opts?.root ?? configDir;
  const { rules, knownRuleNames, markdoc, markdocSchema } = await normalizeConfig(
    config,
    configDir,
    root,
    opts?.warn
  );
  const { problems } = await runRules(
    [{ path: opts?.filePath ?? 'content.md', content, metadata: opts?.metadata }],
    rules,
    { knownRuleNames, markdoc, markdocSchema, configDir, root }
  );
  return problems;
}

/** A file `lintFiles` could not read and therefore did not lint. */
export interface SkippedFile {
  path: string;
  /** The error message from the failed read. */
  reason: string;
}

/**
 * Lints markdown files from disk, and writes the fixes back when `opts.fix` is set.
 *
 * `config` is either a `RecheckConfig` or rules that are already validated (for
 * example from `loadConfig()`), which skips validation.
 *
 * Files that can't be read are skipped with a warning and listed in `skippedFiles`.
 *
 * `opts.configDir` is the folder of the config file: a path or a file pattern in the config
 * resolves from it. Defaults to `process.cwd()`.
 *
 * `opts.root` is the project root: no file outside it is read, also after symbolic links are
 * followed. A linted file outside it is skipped, a config path outside it is a config error, an
 * image outside it is treated as missing, and a link target outside it is not checked.
 * Without it, the root is `configDir`, or the closest folder that holds `configDir` and every
 * path in `paths`, and a config path must be inside `configDir`. Pass `opts.root` when the paths
 * come from a source that you do not trust.
 *
 * `opts.maxProblems` stops linting further files once that many problems are found,
 * and sets `truncated`.
 */
export async function lintFiles(
  paths: string[],
  config: RecheckConfig | NormalizedRule[],
  opts?: {
    fix?: boolean;
    root?: string;
    maxProblems?: number;
    configDir?: string;
    warn?: (message: string) => void;
  }
): Promise<{
  problems: Problem[];
  fixedFiles: Map<string, string>;
  skippedFiles: SkippedFile[];
  truncated: boolean;
  /**
   * Fixes that were not applied because they overlap another fix or would rewrite a Markdoc tag.
   */
  skippedFixes: Fix[];
}> {
  const configDir = opts?.configDir ?? process.cwd();
  const root = resolveProjectRoot(opts?.root ?? projectRootFor(configDir, paths));
  // A `NormalizedRule[]` has no Markdoc settings, so Markdoc stays off here.
  // For Markdoc support, use `resolveRecheckConfig()` and pass its result on, as `runLint` does.
  const { rules, knownRuleNames, markdoc, markdocSchema } = Array.isArray(config)
    ? {
        rules: filterEnabledRules(config).enabled,
        knownRuleNames: new Set(config.map((rule) => rule.name)),
        markdoc: false,
        markdocSchema: null as MarkdocSchema | null,
      }
    : await normalizeConfig(config, configDir, opts?.root, opts?.warn);
  const loadImageMeta = needsImageMetadata(rules);

  const fileResults = await mapLimit(
    paths,
    READ_CONCURRENCY,
    async (filePath): Promise<{ file: FileInput } | { skipped: SkippedFile }> => {
      let content: string;
      try {
        content = await readFileInProjectRoot(root, filePath);
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        opts?.warn?.(`recheck: could not read ${filePath}, skipping (${reason})`);
        return { skipped: { path: filePath, reason } };
      }
      const metadata = loadImageMeta
        ? await loadImageMetadata(filePath, content, root.path)
        : undefined;
      return { file: { path: filePath, content, metadata } };
    }
  );
  const files: FileInput[] = [];
  const skippedFiles: SkippedFile[] = [];
  for (const result of fileResults) {
    if ('file' in result) files.push(result.file);
    else skippedFiles.push(result.skipped);
  }

  // With `fix`, repeat until no more fixes apply, because one fix can create a new problem.
  const runnerOptions = {
    maxProblems: opts?.maxProblems,
    knownRuleNames,
    markdoc,
    markdocSchema,
    configDir,
    root: root.path,
  };
  const result = opts?.fix
    ? await runRulesUntilStable(files, rules, runnerOptions)
    : await runRules(files, rules, runnerOptions);

  if (opts?.fix) {
    for (const [filePath, fixedContent] of result.fixedFiles) {
      await fs.writeFile(filePath, fixedContent, 'utf8');
    }
  }

  return { ...result, skippedFiles };
}

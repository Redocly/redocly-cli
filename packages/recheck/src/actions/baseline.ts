import * as pathModule from 'path';

import { DEFAULT_BASELINE_FILE, type ResolvedRecheckConfig } from '../config/resolve.js';
import { buildBaseline, serializeBaseline, baselineKeyMapper } from '../core/baseline.js';
import { needsImageMetadata, loadImageMetadata } from '../core/files.js';
import {
  projectRootFor,
  readFileInProjectRoot,
  resolveProjectRoot,
  writeFileInProjectRoot,
} from '../core/project-root.js';
import { filterEnabledRules } from '../core/rule-filters.js';
import { runRules, type FileInput } from '../core/runner.js';
import type { Problem } from '../types/index.js';
import { lintEmbeddedInputs, type EmbeddedInput } from './embedded.js';
import { discoverFilesForRoots, toRoots } from './roots.js';

export interface BaselineRunResult {
  roots: string[];
  filesFound: number;
  unreadableFiles: string[];
  // Linted paths that are outside the project root after symbolic links are followed.
  pathsOutsideRoot: string[];
  outPath: string;
  errorCount: number;
  baselinedFileCount: number;
  apiDescriptionCount: number;
}

/**
 * Runs all configured rules and writes the baseline file: the error count for each
 * file and rule. The format is in core/baseline.ts.
 */
export async function generateBaseline(
  paths: string | string[] = '.',
  config: ResolvedRecheckConfig,
  options: {
    embeddedInputs?: EmbeddedInput[];
    // Returns true for a finding the caller's ignore file suppresses. The
    // baseline must drop the same findings `runLint` drops, or every run
    // reports the extra entries as stale.
    isIgnored?: (problem: Problem) => boolean;
  } = {}
): Promise<BaselineRunResult> {
  const embeddedInputs = options.embeddedInputs ?? [];
  const roots = Array.isArray(paths) && paths.length === 0 ? [] : toRoots(paths);
  const configDir = config.configDir;

  const { enabled: rulesToRun } = filterEnabledRules(config.rules);
  const projectRoot = resolveProjectRoot(projectRootFor(configDir, roots));
  const { files, pathsOutsideRoot } = await discoverFilesForRoots(roots, projectRoot);

  const loadImageMeta = needsImageMetadata(rulesToRun);
  const fileInputs: FileInput[] = [];
  const unreadableFiles: string[] = [];
  for (const filePath of files) {
    try {
      const content = await readFileInProjectRoot(projectRoot, filePath);
      const metadata = loadImageMeta
        ? await loadImageMetadata(filePath, content, projectRoot.path)
        : undefined;
      fileInputs.push({ path: filePath, content, metadata });
    } catch {
      unreadableFiles.push(filePath);
    }
  }

  const runnerOptions = {
    knownRuleNames: new Set(config.rules.map((rule) => rule.name)),
    markdoc: config.markdoc,
    markdocSchema: config.markdocSchema,
    configDir,
    root: projectRoot.path,
  };
  const { problems } = await runRules(fileInputs, rulesToRun, runnerOptions);

  if (embeddedInputs.length > 0) {
    const { enabled: descriptionRulesToRun } = filterEnabledRules(config.descriptionRules);
    const embedded = await lintEmbeddedInputs(embeddedInputs, descriptionRulesToRun, runnerOptions);
    problems.push(...embedded.problems);
  }

  const isIgnored = options.isIgnored;
  const kept = isIgnored ? problems.filter((problem) => !isIgnored(problem)) : problems;
  const errors = kept.filter((problem) => problem.severity === 'error');
  const baseline = buildBaseline(errors, baselineKeyMapper(configDir));
  const outPath = pathModule.resolve(configDir, DEFAULT_BASELINE_FILE);
  await writeFileInProjectRoot(projectRoot, outPath, serializeBaseline(baseline));

  return {
    roots,
    filesFound: files.length,
    unreadableFiles,
    pathsOutsideRoot,
    outPath,
    errorCount: errors.length,
    baselinedFileCount: Object.keys(baseline.files).length,
    apiDescriptionCount: embeddedInputs.length,
  };
}

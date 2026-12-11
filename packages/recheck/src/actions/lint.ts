import * as pathModule from 'path';

import type { ResolvedRecheckConfig } from '../config/resolve.js';
import { parseBaseline, compareToBaseline, baselineKeyMapper } from '../core/baseline.js';
import { loadChangedFiles, needsImageMetadata, loadImageMetadata } from '../core/files.js';
import {
  projectRootFor,
  readFileInProjectRoot,
  resolveProjectRoot,
  writeFileInProjectRoot,
} from '../core/project-root.js';
import {
  applyFilters,
  assertRuleNamesKnown,
  matchesRuleName,
  UnknownRuleNameError,
} from '../core/rule-filters.js';
import { runRules, runRulesUntilStable, type FileInput } from '../core/runner.js';
import type { Fix, NormalizedRule, Problem } from '../types/index.js';
import { lintEmbeddedInputs, type EmbeddedInput } from './embedded.js';
import { discoverFilesForRoots, toRoots } from './roots.js';

export interface LintOptions {
  severity?: 'off' | 'info' | 'warn' | 'warning' | 'error';
  tags?: (string | number)[];
  rules?: string[];
  excludeRules?: string[];
  fix?: boolean;
  changedOnly?: boolean;
  changedListPath?: string;
  // Descriptions extracted from API documents; they lint in embedded mode.
  embeddedInputs?: EmbeddedInput[];
  // Local API files that were read for descriptions; a parsed file with none still counts as scanned.
  apiFiles?: string[];
  // API files that could not be read; their baseline entries are neither matched nor stale.
  unreadableFiles?: string[];
  // Returns true for a finding the caller's ignore file suppresses.
  isIgnored?: (problem: Problem) => boolean;
}

export interface LintRunReport {
  roots: string[];
  // Embedded descriptions passed in, before the changed-file filter.
  apiDescriptionCount: number;
  ruleCount: number;
  disabledRuleCount: number;
  filesFound: number;
  // Only set with `changedOnly`: how many found files are on the changed list.
  changedFilter?: { provided: boolean; matched: number };
  unreadableFiles: string[];
  // Linted paths that are outside the project root after symbolic links are followed.
  pathsOutsideRoot: string[];
  scannedFileCount: number;
  // API files the description rules covered: files with embedded inputs and parsed API files.
  scannedDescriptionFileCount: number;
  executedDescriptionRuleCount: number;
  problems: Problem[];
  fixes?: { applied: Fix[]; skippedCount: number };
  // Fixable findings inside API descriptions; fixes never apply there.
  descriptionFixesSkipped: number;
  suppressedByIgnoreFile: number;
  baseline?: { matched: number; new: number; stale: number };
  empty: boolean;
}

export type LintRunResult =
  | { status: 'unknown-rule'; message: string; available: string[] }
  | { status: 'baseline-missing'; baselinePath: string; report: LintRunReport }
  | { status: 'failed'; message: string; report: LintRunReport }
  | ({ status: 'completed' } & LintRunReport);

// Filters one rule set by name. It does not check for unknown names:
// `assertRuleNamesKnown` already checked pages and descriptions together.
function narrowByRuleNames(
  rules: NormalizedRule[],
  include: string[],
  exclude: string[]
): NormalizedRule[] {
  let narrowed = rules;
  if (include.length > 0) {
    narrowed = narrowed.filter((rule) => include.some((name) => matchesRuleName(rule, name)));
  }
  if (exclude.length > 0) {
    narrowed = narrowed.filter((rule) => !exclude.some((name) => matchesRuleName(rule, name)));
  }
  return narrowed;
}

export async function runLint(
  paths: string | string[] = '.',
  config: ResolvedRecheckConfig,
  options: LintOptions
): Promise<LintRunResult> {
  let embeddedInputs = options.embeddedInputs ?? [];
  let apiFiles = options.apiFiles ?? [];
  // An empty path list means no page discovery. A call with no paths uses the default `.`.
  const roots = Array.isArray(paths) && paths.length === 0 ? [] : toRoots(paths);

  const ruleNames = options.rules ?? [];
  const excludeRuleNames = options.excludeRules ?? [];
  let rulesToRun: NormalizedRule[];
  let disabledCount: number;
  let descriptionRules: NormalizedRule[] = [];
  try {
    ({ filtered: rulesToRun, disabledCount } = applyFilters(config.rules, {
      severity: options.severity,
      tags: options.tags,
    }));
    // A name filter must match a rule in effect on pages or, when the run has
    // description inputs, on descriptions: `apiDescriptions.rules` can turn on
    // a rule that is `off` for pages. The check runs once over both sides;
    // each side then narrows on its own, so a name the other side matches
    // leaves this side empty instead of failing the run.
    if (embeddedInputs.length > 0 || apiFiles.length > 0) {
      descriptionRules = applyFilters(config.descriptionRules, {
        severity: options.severity,
        tags: options.tags,
      }).filtered;
    }
    assertRuleNamesKnown([...rulesToRun, ...descriptionRules], [...ruleNames, ...excludeRuleNames]);
  } catch (error) {
    if (error instanceof UnknownRuleNameError) {
      return { status: 'unknown-rule', message: error.message, available: error.available };
    }
    throw error;
  }
  rulesToRun = narrowByRuleNames(rulesToRun, ruleNames, excludeRuleNames);
  descriptionRules = narrowByRuleNames(descriptionRules, ruleNames, excludeRuleNames);

  const report: LintRunReport = {
    roots,
    apiDescriptionCount: embeddedInputs.length,
    ruleCount: rulesToRun.length,
    disabledRuleCount: disabledCount,
    filesFound: 0,
    unreadableFiles: [],
    pathsOutsideRoot: [],
    scannedFileCount: 0,
    scannedDescriptionFileCount: 0,
    executedDescriptionRuleCount: 0,
    problems: [],
    descriptionFixesSkipped: 0,
    suppressedByIgnoreFile: 0,
    empty: true,
  };

  try {
    const projectRoot = resolveProjectRoot(projectRootFor(config.configDir, roots));
    const discovered = await discoverFilesForRoots(roots, projectRoot);
    let files = discovered.files;
    report.pathsOutsideRoot = discovered.pathsOutsideRoot;
    report.filesFound = files.length;

    // With a baseline, still compare when no files are found: deleting the last
    // baselined files makes their entries stale. Changed-only runs skip this,
    // unless they have API files: a changed API file without descriptions
    // must still be compared.
    if (files.length === 0 && embeddedInputs.length === 0) {
      const compareBaseline =
        config.baselinePath !== undefined && (!options.changedOnly || apiFiles.length > 0);
      if (!compareBaseline) return { status: 'completed', ...report };
    }

    // The changed-file filter covers pages and API descriptions alike.
    if (options.changedOnly) {
      const changedCandidates = await loadChangedFiles(options.changedListPath);
      if (!changedCandidates || changedCandidates.length === 0) {
        report.changedFilter = { provided: false, matched: 0 };
        return { status: 'completed', ...report };
      }
      const changedSet = new Set(
        changedCandidates.map((candidate) =>
          pathModule.isAbsolute(candidate) ? candidate : pathModule.resolve(candidate)
        )
      );
      const changedFiles = files.filter((file) => changedSet.has(pathModule.resolve(file)));
      const changedEmbeddedInputs = embeddedInputs.filter((input) =>
        changedSet.has(pathModule.resolve(input.file))
      );
      apiFiles = apiFiles.filter((file) => changedSet.has(pathModule.resolve(file)));
      // Pages plus the distinct API files the list kept, whether they carry
      // descriptions or not.
      const changedApiFiles = new Set([
        ...changedEmbeddedInputs.map((input) => input.file),
        ...apiFiles,
      ]);
      report.changedFilter = {
        provided: true,
        matched: changedFiles.length + changedApiFiles.size,
      };
      if (
        changedFiles.length === 0 &&
        changedEmbeddedInputs.length === 0 &&
        (apiFiles.length === 0 || config.baselinePath === undefined)
      ) {
        return { status: 'completed', ...report };
      }
      files = changedFiles;
      embeddedInputs = changedEmbeddedInputs;
    }

    const loadImageMeta = needsImageMetadata(rulesToRun);
    const fileInputs: FileInput[] = [];
    for (const filePath of files) {
      try {
        const content = await readFileInProjectRoot(projectRoot, filePath);
        const metadata = loadImageMeta
          ? await loadImageMetadata(filePath, content, projectRoot.path)
          : undefined;
        fileInputs.push({ path: filePath, content, metadata });
      } catch {
        report.unreadableFiles.push(filePath);
      }
    }
    report.scannedFileCount = fileInputs.length;
    report.empty = false;

    // Includes rules set to `off`, so a directive that turns one off is not reported as unknown.
    const runnerOptions = {
      knownRuleNames: new Set(config.rules.map((rule) => rule.name)),
      markdoc: config.markdoc,
      markdocSchema: config.markdocSchema,
      configDir: config.configDir,
      root: projectRoot.path,
    };
    const {
      problems: pageProblems,
      fixedFiles,
      fixes,
      skippedFixes,
    } = options.fix
      ? await runRulesUntilStable(fileInputs, rulesToRun, runnerOptions)
      : await runRules(fileInputs, rulesToRun, runnerOptions);

    if (options.fix) {
      for (const [filePath, fixedContent] of fixedFiles) {
        await writeFileInProjectRoot(projectRoot, filePath, fixedContent);
      }
      report.fixes = { applied: fixes, skippedCount: skippedFixes.length };
    }

    let problems: Problem[] = [...pageProblems];
    const executedDescriptionRules = new Set<string>();
    // A scanned API file with zero descriptions still needs the description
    // rules recorded as executed, so a leftover baseline entry for it goes stale.
    if (embeddedInputs.length > 0 || apiFiles.length > 0) {
      const noRulesLeftForDescriptions = ruleNames.length > 0 && descriptionRules.length === 0;

      if (!noRulesLeftForDescriptions) {
        for (const rule of descriptionRules) executedDescriptionRules.add(rule.name);
        const embedded = await lintEmbeddedInputs(embeddedInputs, descriptionRules, runnerOptions);
        problems.push(...embedded.problems);
        report.descriptionFixesSkipped = options.fix ? embedded.fixableCount : 0;
        report.executedDescriptionRuleCount = descriptionRules.length;
      }
    }
    if (options.isIgnored) {
      const isIgnored = options.isIgnored;
      const kept = problems.filter((problem) => !isIgnored(problem));
      report.suppressedByIgnoreFile = problems.length - kept.length;
      problems = kept;
    }

    // Union with `apiFiles`: a parsed API file with no local descriptions has
    // no entry in `embeddedInputs`, but it was still scanned.
    const scannedDescriptionFiles = [
      ...new Set([...embeddedInputs.map((input) => input.file), ...apiFiles]),
    ];
    report.scannedDescriptionFileCount = scannedDescriptionFiles.length;

    report.problems = problems;
    if (config.baselinePath) {
      let baselineText: string;
      try {
        baselineText = await readFileInProjectRoot(projectRoot, config.baselinePath);
      } catch {
        return { status: 'baseline-missing', baselinePath: config.baselinePath, report };
      }
      const baseline = parseBaseline(baselineText, config.baselinePath);
      const toKey = baselineKeyMapper(config.configDir);
      const comparison = compareToBaseline(problems, baseline, {
        scannedFiles: [...fileInputs.map((file) => file.path), ...scannedDescriptionFiles],
        // Page rules run over the walked roots, so a run with no root ran
        // none of them; description rules run over embedded inputs and
        // any parsed API file.
        executedRules: new Set([
          ...(roots.length > 0 ? rulesToRun.map((rule) => rule.name) : []),
          ...executedDescriptionRules,
        ]),
        toKey,
        // A changed-only run does not scan every file, so a missing file means nothing there.
        scanRoots: options.changedOnly ? undefined : roots.map(toKey),
        skipFiles: new Set((options.unreadableFiles ?? []).map(toKey)),
      });
      report.problems = comparison.problems;
      report.baseline = {
        matched: comparison.suppressed,
        new: comparison.newFindings,
        stale: comparison.staleEntries,
      };
    }

    return { status: 'completed', ...report };
  } catch (error) {
    return {
      status: 'failed',
      message: error instanceof Error ? error.message : 'Unknown error',
      report,
    };
  }
}

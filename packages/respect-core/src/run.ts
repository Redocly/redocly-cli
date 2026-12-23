import {
  type Config,
  type CollectSpecData,
  type LoggerInterface,
  type BaseResolver,
} from '@redocly/openapi-core';

import { calculateCoverage } from './modules/api-coverage/calculate-coverage.js';
import { getUnmatchedServerOverrides } from './modules/flow-runner/get-unmatched-server-overrides.js';
import { runTestFile } from './modules/flow-runner/index.js';
import { displayErrors, displaySummary, calculateTotals } from './modules/logger-output/index.js';
import { type ExecutedStepsCount, type RunFileResult, type RunOptions } from './types.js';

export type RespectOptions = {
  files: string[];
  input?: string | string[];
  server?: string | string[];
  workflow?: string[];
  skip?: string[];
  verbose?: boolean;
  severity?: string;
  config: Config;
  maxSteps: number;
  maxFetchTimeout: number;
  executionTimeout?: number;
  collectSpecData?: CollectSpecData;
  requestFileLoader: { getFileBody: (filePath: string) => Promise<Blob> };
  envVariables?: Record<string, string>;
  version?: string;
  logger: LoggerInterface;
  fetch: typeof fetch;
  externalRefResolver?: BaseResolver;
  skipLint?: boolean;
  noSecretsMasking?: boolean;
  coverage?: boolean;
  allowAdditionalProperties?: boolean;
};

export async function run(options: RespectOptions): Promise<RunFileResult[]> {
  const executedStepsCount = { value: 0 };
  const { files, executionTimeout, collectSpecData } = options;

  const executionDeadline = executionTimeout ? Date.now() + executionTimeout : undefined;

  const testsRunProblemsStatus: boolean[] = [];
  const runAllFilesResult = [];

  for (const path of files) {
    const result = await runFile({
      options: { ...options, file: path, executionDeadline },
      startedAt: performance.now(),
      collectSpecData,
      executedStepsCount,
    });

    testsRunProblemsStatus.push(result.hasProblems);
    runAllFilesResult.push(result);
  }

  for (const key of getUnmatchedServerOverrides(options.server, runAllFilesResult)) {
    options.logger.warn(
      `The --server override for "${key}" was not used: no API description in this run has this name, URL, or path. Write a path relative to the working directory, not to the Arazzo file.\n`
    );
  }

  return runAllFilesResult;
}

async function runFile({
  options,
  startedAt,
  executedStepsCount,
  collectSpecData,
}: {
  options: RunOptions;
  startedAt: number;
  executedStepsCount: ExecutedStepsCount;
  collectSpecData?: CollectSpecData;
}): Promise<RunFileResult> {
  const result = await runTestFile({ options, collectSpecData, executedStepsCount });

  const { executedWorkflows, ctx } = result;
  const totals = calculateTotals(executedWorkflows);
  const hasProblems = totals.workflows.failed > 0;
  const hasWarnings = totals.workflows.warnings > 0;
  const hasGlobalTimeoutError = executedWorkflows.some((workflow) => workflow.globalTimeoutError);

  if (totals.steps.failed > 0 || totals.steps.warnings > 0 || totals.steps.skipped > 0) {
    displayErrors(executedWorkflows, options.logger, ctx);
  }

  displaySummary({ startedAt, workflows: executedWorkflows, options });

  return {
    hasProblems,
    hasWarnings,
    file: options.file,
    executedWorkflows,
    options,
    ctx,
    totalTimeMs: performance.now() - startedAt,
    totalRequests: totals.totalRequests,
    globalTimeoutError: hasGlobalTimeoutError,
    ...(ctx.noSecretsMasking && { secretValues: Array.from(ctx.secretsSet) || [] }),
    ...(options.coverage && { coverage: calculateCoverage([{ ctx, executedWorkflows }]) }),
  };
}

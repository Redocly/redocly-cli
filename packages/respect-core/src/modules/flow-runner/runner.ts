import { BaseResolver, type CollectSpecData, type Config } from '@redocly/openapi-core';
import { blue, red } from 'colorette';
import { basename } from 'node:path';

import type {
  TestDescription,
  AppOptions,
  TestContext,
  RunOptions,
  Workflow,
  SourceDescription,
  Check,
  RunWorkflowInput,
  WorkflowExecutionResult,
  ExecutedStepsCount,
  Step,
} from '../../types.js';
import { ApiFetcher } from '../../utils/api-fetcher.js';
import { CHECKS } from '../checks/index.js';
import { resolveWorkflowReference } from '../context-parser/index.js';
import {
  printWorkflowSeparator,
  printRequiredWorkflowSeparator,
  printUnknownStep,
} from '../logger-output/helpers.js';
import { calculateTotals } from '../logger-output/index.js';
import { evaluateRuntimeExpressionPayload } from '../runtime-expressions/index.js';
import { collectSecretValues, createTestContext } from './context/create-test-context.js';
import { createRuntimeExpressionCtx, mergeWorkflowInputs } from './context/index.js';
import { bundleArazzo } from './get-test-description-from-file.js';
import { getWorkflowsToRun } from './get-workflows-to-run.js';
import { resolveRunningWorkflows } from './resolve-running-workflows.js';
import { runStep } from './run-step.js';

export async function runTestFile({
  options,
  collectSpecData,
  executedStepsCount,
}: {
  options: RunOptions;
  collectSpecData?: CollectSpecData;
  executedStepsCount: ExecutedStepsCount;
}) {
  const workflowOptions = {
    ...options,
    filePath: options.file,
    metadata: { ...options },
  };

  const bundledTestDescription = await bundleArazzo({
    filePath: options.file,
    collectSpecData,
    version: options?.version,
    logger: options.logger,
    externalRefResolver: options?.externalRefResolver,
    skipLint: options?.skipLint,
  });
  return await runWorkflows({
    testDescription: bundledTestDescription,
    options: workflowOptions,
    executedStepsCount,
  });
}

async function runWorkflows({
  testDescription,
  options,
  executedStepsCount,
}: {
  testDescription: TestDescription;
  options: AppOptions;
  executedStepsCount: ExecutedStepsCount;
}) {
  const apiClient = new ApiFetcher({
    fetch: options.fetch,
  });

  const ctx = await createTestContext(testDescription, options, apiClient);

  const workflowsToRun = resolveRunningWorkflows(options.workflow);
  const workflowsToSkip = resolveRunningWorkflows(options.skip);

  const workflows = getWorkflowsToRun({
    workflows: ctx.workflows,
    workflowsToRun,
    workflowsToSkip,
    logger: ctx.options.logger,
  });

  const executedWorkflows: WorkflowExecutionResult[] = [];

  for (const workflow of workflows) {
    ctx.executedSteps = [];
    // run dependencies workflows first
    if (workflow.dependsOn?.length) {
      try {
        await handleDependsOn({ workflow, ctx, config: options.config, executedStepsCount });
      } catch (error) {
        if (!(error instanceof WorkflowDependencyError)) {
          throw error;
        }

        // an unresolvable or failed dependsOn dependency fails this workflow
        // but must not abort the remaining workflows and files
        const failureTime = performance.now();
        const failedCheckName = error.globalTimeoutError
          ? 'GLOBAL_TIMEOUT_ERROR'
          : 'UNEXPECTED_ERROR';
        // a synthetic step to carry the failed check; it has no operation to call
        const failedStep = {
          stepId: 'dependsOn',
          checks: [
            {
              name: CHECKS[failedCheckName],
              message: error.message,
              passed: false,
              severity: ctx.severity[failedCheckName],
            },
          ],
        } as Step;

        printWorkflowSeparator({
          fileName: basename(ctx.options.filePath),
          workflowName: workflow.workflowId,
          logger: options.logger,
        });
        printUnknownStep(failedStep, options.logger);

        executedWorkflows.push({
          type: 'workflow',
          workflowId: workflow.workflowId,
          startTime: failureTime,
          endTime: failureTime,
          totalTimeMs: calculateWorkflowTotalTimeMs(ctx.executedSteps),
          executedSteps: [...ctx.executedSteps, failedStep],
          ctx,
          globalTimeoutError: error.globalTimeoutError,
        });
        continue;
      }
    }

    const workflowExecutionResult = await runWorkflow({
      workflowInput: workflow.workflowId,
      ctx,
      executedStepsCount,
    });

    executedWorkflows.push(workflowExecutionResult);
  }

  return { ctx, executedWorkflows };
}

export async function runWorkflow({
  workflowInput,
  ctx,
  inputs,
  fromStepId,
  skipLineSeparator,
  parentStepId,
  invocationContext,
  executedStepsCount,
  retriesLeft,
  retryingStepIds,
  callStack = [],
}: RunWorkflowInput): Promise<WorkflowExecutionResult> {
  const { logger } = ctx.options;
  const workflowStartTime = performance.now();
  const fileBaseName = basename(ctx.options.filePath);
  const workflow =
    typeof workflowInput === 'string'
      ? ctx.workflows.find((w) => w.workflowId === workflowInput)
      : workflowInput;

  if (!workflow) {
    throw new Error(`\n ${blue('Workflow')} ${workflowInput} ${blue('not found')} \n`);
  }

  const workflowId = workflow.workflowId;
  const workflowInputSchema = workflow.inputs;
  // Keep `undefined` when nothing is passed. Success criteria read the inputs as is,
  // and `$inputs.x` on `undefined` reports an unresolved expression, while on `{}` it evaluates to false.
  const runInputs = inputs
    ? { ...ctx.$workflows[workflowId].inputs, ...inputs }
    : ctx.$workflows[workflowId].inputs;
  // A goto re-enters the workflow with inputs that were already checked.
  const onInvalidInputs = (problems: string) => {
    if (!fromStepId) {
      logger.warn(
        `Workflow "${workflowId}" runs with inputs that don't match its inputs schema: ${problems}.\n`
      );
    }
  };

  // The run gets its own copy of the workflow entry, so the inputs passed to it
  // don't leak into later or concurrent runs of the same workflow.
  // The copy shares the steps object, so step data stays visible to the caller.
  const runCtx: TestContext = {
    ...ctx,
    $workflows: {
      ...ctx.$workflows,
      [workflowId]: {
        ...ctx.$workflows[workflowId],
        inputs: workflowInputSchema
          ? mergeWorkflowInputs({
              inputs: runInputs,
              workflowInputSchema,
              env: ctx.options.envVariables,
              onInvalidInputs,
            })
          : runInputs,
      },
    },
  };
  // the inputs that a step or an action passes are known only when the workflow runs
  collectSecretValues(runCtx, workflowInputSchema, runCtx.$workflows[workflowId].inputs);

  if (!fromStepId) {
    printWorkflowSeparator({
      fileName: fileBaseName,
      workflowName: workflowId,
      skipLineSeparator,
      logger,
    });
  }

  const fromStepIndex = fromStepId
    ? workflow.steps.findIndex((step) => step.stepId === fromStepId)
    : 0;

  const workflowSteps = workflow.steps.slice(fromStepIndex);

  // Reset $steps before running workflow steps.
  // A goto to a step in this workflow keeps the outputs of steps that already ran.
  if (!fromStepId) {
    runCtx.$steps = {};
  } else {
    for (const stepToReset of workflowSteps) {
      delete runCtx.$steps[stepToReset.stepId];
    }
  }
  const currentCall = {
    filePath: ctx.options.filePath,
    workflowId,
    fromStepId,
    executedSteps: executedStepsCount.value,
  };
  for (const step of workflowSteps) {
    try {
      const stepResult = await runStep({
        step,
        ctx: runCtx,
        workflowId,
        executedStepsCount,
        retriesLeft,
        retryingStepIds,
        callStack: [...callStack, currentCall],
      });

      // When `end` action is used, we should not continue with the next steps
      if (stepResult?.shouldEnd) {
        break;
      }
    } catch (err: any) {
      const failedCall: Check = {
        name: CHECKS.UNEXPECTED_ERROR,
        message: err.message,
        passed: false,
        severity: runCtx.severity['UNEXPECTED_ERROR'],
      };
      step.checks.push(failedCall);
      runCtx.executedSteps.push(step);
    }
  }

  const hasFailedTimeoutSteps = runCtx.executedSteps.some((entry) =>
    isWorkflowExecutionResult(entry)
      ? entry.globalTimeoutError
      : entry.checks.some((check) => !check.passed && check.name === CHECKS.GLOBAL_TIMEOUT_ERROR)
  );

  // workflow level outputs
  let workflowOutputs: Record<string, unknown> | undefined;
  if (workflow.outputs && workflowId && !hasFailedTimeoutSteps) {
    if (!ctx.$outputs) {
      ctx.$outputs = {};
    }
    if (!ctx.$outputs[workflowId]) {
      ctx.$outputs[workflowId] = {};
    }

    const runtimeExpressionContext = createRuntimeExpressionCtx({
      ctx: {
        ...runCtx,
        $inputs: {
          ...runCtx.$inputs,
          ...runCtx.$workflows[workflowId]?.inputs,
        },
      },
      workflowId,
    });

    const hasFailedSteps = hasFailedLastAttempt(runCtx.executedSteps);
    const outputs: Record<string, any> = {};
    for (const outputKey of Object.keys(workflow.outputs)) {
      try {
        outputs[outputKey] = evaluateRuntimeExpressionPayload({
          payload: workflow.outputs[outputKey],
          context: runtimeExpressionContext,
          logger: ctx.options.logger,
        });
      } catch (error: any) {
        // A failed step leaves the values its outputs read unset, and the step reports the failure.
        if (hasFailedSteps) continue;
        throw new Error(
          `Failed to resolve output "${outputKey}" in workflow "${workflowId}": ${error.message}`
        );
      }
    }
    ctx.$outputs[workflowId] = outputs;
    // written to the caller's entry, not the run's copy, so the caller can read them
    ctx.$workflows[workflowId].outputs = outputs;
    workflowOutputs = outputs;
  }

  workflow.time = Math.ceil(performance.now() - workflowStartTime);
  logger.printNewLine();

  const endTime = performance.now();

  return {
    type: 'workflow',
    invocationContext,
    workflowId,
    stepId: parentStepId,
    startTime: workflowStartTime,
    endTime,
    totalTimeMs: calculateWorkflowTotalTimeMs(runCtx.executedSteps),
    executedSteps: runCtx.executedSteps,
    ctx: runCtx,
    globalTimeoutError: hasFailedTimeoutSteps,
    // the inputs and outputs of this run, so the JSON logs show what each run received and produced
    inputs: runCtx.$workflows[workflowId].inputs,
    outputs: workflowOutputs,
  };
}

// Thrown when a dependsOn entry cannot be resolved to a workflow or a dependency
// workflow fails. Handled per workflow in runWorkflows so one broken dependency
// doesn't abort the rest of the run.
class WorkflowDependencyError extends Error {
  globalTimeoutError: boolean;

  constructor(message: string, globalTimeoutError = false) {
    super(message);
    this.globalTimeoutError = globalTimeoutError;
  }
}

async function handleDependsOn({
  workflow,
  ctx,
  config,
  executedStepsCount,
}: {
  workflow: Workflow;
  ctx: TestContext;
  config: Config;
  executedStepsCount: ExecutedStepsCount;
}) {
  if (!workflow.dependsOn?.length) return;

  // resolve every reference before starting any dependency run, so one broken
  // reference cannot leave sibling dependency workflows running unawaited
  const resolvedDependencies = workflow.dependsOn.map((workflowId) => {
    const resolvedWorkflow = resolveWorkflowReference({ ref: workflowId, ctx });

    if (!resolvedWorkflow) {
      throw new WorkflowDependencyError(
        `Workflow ${red(workflowId)} from dependsOn of workflow ${red(
          workflow.workflowId
        )} is not found.`
      );
    }

    return { workflowId, resolvedWorkflow };
  });

  const dependenciesWorkflows = await Promise.all(
    resolvedDependencies.map(async ({ workflowId, resolvedWorkflow }) => {
      const workflowCtx = await resolveWorkflowContext(workflowId, resolvedWorkflow, ctx, config);

      printRequiredWorkflowSeparator(workflow.workflowId, ctx.options.logger);
      return runWorkflow({
        workflowInput: resolvedWorkflow,
        ctx: workflowCtx,
        skipLineSeparator: true,
        invocationContext: `Dependency of workflow ${workflow.workflowId}`,
        executedStepsCount,
      });
    })
  );

  // the dependency runs are entries of the dependent workflow, like the workflows its steps call,
  // so their requests, steps, and checks are in its results
  ctx.executedSteps.push(...dependenciesWorkflows);

  const failedDependencies = dependenciesWorkflows
    .filter((dependencyWorkflow) => calculateTotals([dependencyWorkflow]).steps.failed > 0)
    .map((dependencyWorkflow) => dependencyWorkflow.workflowId);

  if (failedDependencies.length) {
    throw new WorkflowDependencyError(
      `Dependent workflows of workflow ${red(workflow.workflowId)} have failed steps: ${red(
        failedDependencies.join(', ')
      )}.`,
      dependenciesWorkflows.some((dependencyWorkflow) => dependencyWorkflow.globalTimeoutError)
    );
  }
}

export async function resolveWorkflowContext(
  workflowId: string | undefined,
  resolvedWorkflow: Workflow,
  ctx: TestContext,
  config: Config
) {
  const sourceDescriptionId =
    workflowId && workflowId.startsWith('$sourceDescriptions.') && workflowId.split('.')[1];

  const testDescription = sourceDescriptionId && ctx.$sourceDescriptions[sourceDescriptionId];
  // executing external workflow should not mutate the original context
  // only outputs are transferred to the parent workflow
  // creating the new ctx for the external workflow or recreate current ctx for local workflow
  // the secrets set is shared, so secrets learned in the external workflow stay masked in the parent
  // the OAuth2 token cache is shared, so the external workflow reuses the tokens of the parent
  return testDescription
    ? await createTestContext(
        testDescription,
        {
          ...ctx.options,
          filePath: findSourceDescriptionUrl(
            sourceDescriptionId,
            ctx.sourceDescriptions,
            ctx.options
          ),
          workflow: [resolvedWorkflow.workflowId],
          skip: undefined,
          config,
        },
        ctx.apiClient,
        ctx.secretsSet,
        ctx.oauth2TokenCache
      )
    : {
        ...ctx,
        executedSteps: [],
      };
}

function findSourceDescriptionUrl(
  sourceDescriptionId: string,
  sourceDescriptions: SourceDescription[] | undefined,
  options: AppOptions
) {
  const sourceDescription =
    sourceDescriptions && sourceDescriptions.find(({ name }) => name === sourceDescriptionId);

  if (!sourceDescription) {
    return '';
  } else if (sourceDescription.type === 'openapi') {
    return sourceDescription.url;
  } else if (sourceDescription.type === 'arazzo') {
    return (options.externalRefResolver ?? new BaseResolver()).resolveExternalRef(
      options.filePath,
      sourceDescription.url
    );
  } else {
    throw new Error(
      `Unknown source description type ${(sourceDescription as SourceDescription).type}`
    );
  }
}

export function isWorkflowExecutionResult(
  step: Step | WorkflowExecutionResult
): step is WorkflowExecutionResult {
  return 'type' in step && step.type === 'workflow';
}

function calculateWorkflowTotalTimeMs(executedSteps: (Step | WorkflowExecutionResult)[]) {
  let totalTime = 0;

  for (const step of executedSteps) {
    if (isWorkflowExecutionResult(step)) {
      totalTime += step.totalTimeMs;
    } else {
      totalTime += step.response?.time || 0;
    }
  }

  return totalTime;
}

// a retry runs the step again in the same run, so the last entry of a step id is its result
function hasFailedLastAttempt(executedSteps: (Step | WorkflowExecutionResult)[]): boolean {
  return executedSteps.some((entry, index) => {
    const isRetriedLater =
      entry.stepId !== undefined &&
      executedSteps.findLastIndex((other) => other.stepId === entry.stepId) !== index;
    if (isRetriedLater) {
      return false;
    }
    if (isWorkflowExecutionResult(entry)) {
      return hasFailedLastAttempt(entry.executedSteps);
    }
    return entry.checks.some((check) => !check.passed && check.severity === 'error');
  });
}

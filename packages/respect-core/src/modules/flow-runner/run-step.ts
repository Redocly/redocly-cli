import { isPlainObject, isSelectorObject } from '@redocly/openapi-core';
import { blue, white, bold, red } from 'colorette';

import type {
  Check,
  Step,
  TestContext,
  Parameter,
  OnSuccessObject,
  OnFailureObject,
  ResolvedParameter,
  ReusableObject,
  ExecutedStepsCount,
} from '../../types.js';
import { delay } from '../../utils/delay.js';
import { CHECKS } from '../checks/index.js';
import {
  getValueFromContext,
  isParameterWithoutIn,
  resolveReusableComponentItem,
  resolveWorkflowReference,
} from '../context-parser/index.js';
import {
  printChildWorkflowSeparator,
  printStepDetails,
  printActionsSeparator,
  printUnknownStep,
} from '../logger-output/helpers.js';
import { calculateTotals } from '../logger-output/index.js';
import { evaluateRuntimeExpressionPayload } from '../runtime-expressions/index.js';
import { callAPIAndAnalyzeResults } from './call-api-and-analyze-results.js';
import { createRuntimeExpressionCtx } from './context/index.js';
import { prepareRequest, type RequestData } from './prepare-request.js';
import { resolveActionInputs } from './resolve-action-inputs.js';
import { runWorkflow, resolveWorkflowContext } from './runner.js';
import { checkCriteria } from './success-criteria/index.js';
import { getUnsupportedCriterionMessage } from './success-criteria/validate-success-criteria.js';

// the expressions that read the request or the response of a step
const REQUEST_EXPRESSION = /\$(statusCode|response|request|url|method)\b/;

// oxlint-disable-next-line sonarjs/cognitive-complexity
export async function runStep({
  step,
  ctx,
  workflowId,
  retriesLeft,
  retriesLeftByAction = {},
  retryingStepIds = [],
  executedStepsCount,
}: {
  step: Step;
  ctx: TestContext;
  workflowId: string | undefined;
  // set for the steps of a workflow that a retry action runs; above 0, it keeps
  // those steps out of the summary until the last retry
  retriesLeft?: number;
  // the retries left of each retry action of this step, by the action's index
  retriesLeftByAction?: Record<number, number>;
  // the steps, as `workflowId/stepId`, whose retry action runs the workflow or step this run is part of
  retryingStepIds?: string[];
  executedStepsCount: ExecutedStepsCount;
}): Promise<{ shouldEnd: boolean } | void> {
  const { executionDeadline } = ctx.options;
  if (executionDeadline !== undefined && Date.now() >= executionDeadline) {
    return endStepAtExecutionTimeout(step, ctx, retriesLeft);
  }

  step = { ...step }; // shallow copy step to avoid mutating the original step
  step.retriesLeft = retriesLeft;
  // a retry copies the previous attempt, which has sent its request and evaluated its outputs
  step.requestSent = false;
  step.outputValues = undefined;

  const workflow = ctx.workflows.find((w) => w.workflowId === workflowId);
  const { stepId, onFailure, onSuccess, workflowId: targetWorkflowRef, parameters } = step;

  const failureActionsToRun = mergeActions<OnFailureObject>(
    onFailure,
    workflow?.failureActions,
    ctx
  );
  const successActionsToRun = mergeActions<OnSuccessObject>(
    onSuccess,
    workflow?.successActions,
    ctx
  );

  const resolvedParameters = parameters?.map(
    (parameter) => resolveReusableComponentItem(parameter, ctx) as ResolvedParameter
  );

  // a step that calls a workflow counts too, because workflows can call each other without end
  executedStepsCount.value++;
  if (executedStepsCount.value > ctx.options.maxSteps) {
    // a retry shares the checks of the previous attempt, so they are copied and not added to
    step.checks = [
      ...step.checks,
      {
        name: CHECKS.MAX_STEPS_REACHED_ERROR,
        message: `Max steps (${ctx.options.maxSteps}) reached`,
        passed: false,
        severity: ctx.severity['MAX_STEPS_REACHED_ERROR'],
      },
    ];
    ctx.executedSteps.push(step);
    return { shouldEnd: true };
  }

  if (targetWorkflowRef) {
    const targetWorkflow = resolveWorkflowReference({ ref: targetWorkflowRef, ctx });

    if (!targetWorkflow) {
      const failedCall: Check = {
        name: CHECKS.UNEXPECTED_ERROR,
        message: `Workflow ${red(targetWorkflowRef)} not found.`,
        passed: false,
        severity: ctx.severity['UNEXPECTED_ERROR'],
      };
      step.checks.push(failedCall);
      // register the step so the failed check is displayed and counted in the totals
      ctx.executedSteps.push(step);
      printUnknownStep(step, ctx.options.logger);
      // a broken workflow reference ends the workflow, same as any other failed step
      return { shouldEnd: true };
    }

    const workflowCtx = await resolveWorkflowContext(
      targetWorkflowRef,
      targetWorkflow,
      ctx,
      ctx.options.config
    );

    // When the step in context specifies a workflowId, then all parameters without `in` maps to workflow inputs.
    const ctxWithInputs = {
      ...ctx,
      $inputs: {
        ...ctx.$inputs,
        ...(workflowId ? ctx.$workflows[workflowId]?.inputs : {}),
      },
    };
    const workflowInputParameters = resolvedParameters
      ? Object.fromEntries(
          resolvedParameters
            .filter(isParameterWithoutIn)
            .map((parameter) => [
              parameter.name,
              evaluateWorkflowInput(parameter.value, ctxWithInputs),
            ])
        )
      : undefined;

    printChildWorkflowSeparator(stepId, ctx.options.logger);
    const stepWorkflowResult = await runWorkflow({
      workflowInput: targetWorkflow,
      ctx: workflowCtx,
      inputs: workflowInputParameters,
      skipLineSeparator: true,
      parentStepId: stepId,
      invocationContext: `Child workflow of step ${stepId}`,
      executedStepsCount,
    });

    ctx.executedSteps.push(stepWorkflowResult);

    const childWorkflowFailed = calculateTotals([stepWorkflowResult]).steps.failed > 0;
    // the step and its actions read the outputs of the workflow it calls as `$outputs`
    const childWorkflowOutputs = workflowCtx.$outputs?.[targetWorkflow.workflowId] || {};
    const stepCtx = { ...ctxWithInputs, $outputs: childWorkflowOutputs };

    // a new list, so a retry does not keep the checks of the previous attempt
    step.checks = [];
    const outputs: Record<string, any> = {};
    try {
      // a failed child workflow has already failed the step, and its outputs can be unset
      if (step.successCriteria && !childWorkflowFailed) {
        for (const criterion of step.successCriteria) {
          const [requestExpression] =
            REQUEST_EXPRESSION.exec([criterion.condition, criterion.context].join(' ')) || [];

          if (requestExpression) {
            step.checks.push({
              name: CHECKS.SUCCESS_CRITERIA_CHECK,
              passed: false,
              message: `${requestExpression} has no value in a step that calls a workflow, because the step sends no request. Check the outputs of the called workflow with $outputs instead.`,
              severity: ctx.severity['SUCCESS_CRITERIA_CHECK'],
              condition: criterion.condition,
            });
          } else {
            step.checks.push(
              ...checkCriteria({ workflowId, step, criteria: [criterion], ctx: stepCtx })
            );
          }
        }
      }

      for (const [outputKey, outputValue] of Object.entries(step.outputs || {})) {
        try {
          const [requestExpression] = REQUEST_EXPRESSION.exec(JSON.stringify(outputValue)) || [];
          if (requestExpression) {
            throw new Error(
              `${requestExpression} has no value in a step that calls a workflow, because the step sends no request. Read the outputs of the called workflow with $outputs instead.`
            );
          }
          outputs[outputKey] = evaluateRuntimeExpressionPayload({
            payload: outputValue,
            context: stepCtx,
            logger: ctx.options.logger,
          });
        } catch (error) {
          // a failed child workflow has already failed the step, and its outputs can be unset
          if (childWorkflowFailed) continue;
          const reason = error instanceof Error ? error.message : String(error);
          throw new Error(`Failed to resolve output "${outputKey}": ${reason}`);
        }
      }
    } catch (error: any) {
      // an invalid criterion or an output without a value fails the step
      const failedCall: Check = {
        name: CHECKS.UNEXPECTED_ERROR,
        message: error.message,
        passed: false,
        severity: ctx.severity['UNEXPECTED_ERROR'],
      };
      step.checks.push(failedCall);
    }

    if (step.outputs) {
      step.outputValues = outputs;
      // save local $steps context
      ctx.$steps[stepId] = {
        outputs,
      };

      // save local $steps context to parent workflow
      if (workflow?.workflowId) {
        ctx.$workflows[workflow.workflowId].steps[stepId] = {
          outputs,
          request: undefined,
          response: undefined,
        };
      }
    }

    if (step.checks.length) {
      // register the step so its checks are displayed and counted in the totals
      ctx.executedSteps.push(step);
      printUnknownStep(step, ctx.options.logger);
    }

    const stepFailed =
      childWorkflowFailed ||
      !step.checks.every((check) => check.passed || ['off', 'warn'].includes(check.severity));

    if (stepFailed) {
      const result = await runActions(failureActionsToRun, 'failure', executedStepsCount, stepCtx);
      if (result?.retriesLeft && result.retriesLeft > 0) {
        return result.stepResult;
      }
      if (result?.shouldEnd) {
        return { shouldEnd: true };
      }
    }

    if (successActionsToRun.length && !stepFailed) {
      const result = await runActions(successActionsToRun, 'success', executedStepsCount, stepCtx);
      if (result?.shouldEnd) {
        return { shouldEnd: true };
      }
    }

    return { shouldEnd: false };
  }
  ctx.executedSteps.push(step);

  if (resolvedParameters && resolvedParameters.length) {
    // When the step in context does not specify a workflowId the `in` field MUST be specified.
    const parameterWithoutIn = resolvedParameters.find((parameter: Parameter) => {
      const resolvedParameter = resolveReusableComponentItem(parameter, ctx) as ResolvedParameter;
      return !('in' in resolvedParameter);
    });

    if (parameterWithoutIn) {
      throw new Error(
        `Parameter "in" is required for ${stepId} step parameter ${parameterWithoutIn.name}`
      );
    }
  }

  let allChecksPassed = false;
  let requestData: RequestData | undefined;

  try {
    if (!workflowId) {
      throw new Error('Workflow name is required to run a step');
    }

    requestData = await prepareRequest(ctx, step, workflowId);

    const checksResult = await callAPIAndAnalyzeResults({
      ctx,
      workflowId,
      step,
      requestData,
    });

    allChecksPassed = Object.values(checksResult).every((check) => check);
  } catch (e: any) {
    step.verboseLog = ctx.apiClient.getVerboseResponseLogs();

    const failedCall: Check = {
      name: CHECKS.UNEXPECTED_ERROR,
      message: e.message,
      passed: false,
      severity: ctx.severity['UNEXPECTED_ERROR'],
    };
    step.checks.push(failedCall);
  }

  const verboseLogs = ctx.options.verbose ? ctx.apiClient.getVerboseLogs() : undefined;
  const verboseResponseLogs = ctx.options.verbose
    ? ctx.apiClient.getVerboseResponseLogs()
    : undefined;
  const requestUrl = requestData?.path || requestData?.serverUrl?.url;
  if (requestUrl) {
    printStepDetails({
      testNameToDisplay: `${requestData?.method.toUpperCase()} ${white(requestUrl)}${
        step.stepId ? ` ${blue('- step')} ${white(bold(step.stepId))}` : ''
      }`,
      checks: step.checks,
      verboseLogs,
      verboseResponseLogs,
      logger: ctx.options.logger,
    });
  } else {
    printUnknownStep(step, ctx.options.logger);
  }

  if (!allChecksPassed) {
    const result = await runActions(failureActionsToRun, 'failure', executedStepsCount);
    if (result?.retriesLeft && result.retriesLeft > 0) {
      // if retriesLeft > 0, it means that the step was retried successfully and we need to
      // return step result to the outer flow
      return result.stepResult;
    }
    if (result?.shouldEnd) {
      return { shouldEnd: true };
    }
  }

  if (successActionsToRun.length && allChecksPassed) {
    const result = await runActions(successActionsToRun, 'success', executedStepsCount);
    if (result?.shouldEnd) {
      return { shouldEnd: true };
    }
  }

  // Internal function to run actions
  // oxlint-disable-next-line sonarjs/cognitive-complexity
  async function runActions(
    actions: OnFailureObject[] | OnSuccessObject[] = [],
    kind: 'failure' | 'success',
    executedStepsCount: ExecutedStepsCount,
    // the context the criteria and the parameters of the actions are evaluated in
    expressionCtx: TestContext = {
      ...ctx,
      $inputs: {
        ...ctx.$inputs,
        ...(workflowId ? ctx.$workflows[workflowId]?.inputs : {}),
      },
    }
  ): Promise<{
    retriesLeft?: number;
    shouldEnd?: boolean;
    stepResult?: { shouldEnd: boolean } | void;
  } | void> {
    // reports a broken action definition or reference as a failed check on the
    // step instead of throwing: an escaped error would make runWorkflow
    // register the step a second time
    function failStepWithActionError(message: string): { shouldEnd: true } {
      const failedCheck: Check = {
        name: CHECKS.UNEXPECTED_ERROR,
        message,
        passed: false,
        severity: ctx.severity['UNEXPECTED_ERROR'],
      };
      step.checks.push(failedCheck);
      if (!ctx.executedSteps.includes(step)) {
        // the child workflow path has not registered nor printed the step yet
        ctx.executedSteps.push(step);
        printUnknownStep(step, ctx.options.logger);
      } else {
        // the plain step path printed the step before the actions ran — print
        // the action failure so the live output doesn't end on a passing step
        printUnknownStep({ ...step, checks: [failedCheck] }, ctx.options.logger);
      }
      return { shouldEnd: true };
    }

    for (const [actionIndex, action] of actions.entries()) {
      const { type, criteria } = action;

      if (action.workflowId && action.stepId) {
        return failStepWithActionError(
          `Cannot use both workflowId: ${action.workflowId} and stepId: ${action.stepId} in ${action.type} action`
        );
      }

      // an action that is only skipped would hide that its criteria were not checked
      const unsupportedMessage = criteria?.map(getUnsupportedCriterionMessage).find(Boolean);
      if (unsupportedMessage) {
        return failStepWithActionError(
          `Cannot check the criteria of the ${type} action ${action.name}: ${unsupportedMessage}`
        );
      }

      const matchesCriteria = checkCriteria({
        workflowId: workflowId,
        step,
        criteria,
        ctx: expressionCtx,
      }).every((check) => check.passed);

      if (matchesCriteria) {
        // the `workflowId` and the `stepId` of an `end` action are not relevant, so they are not resolved
        if (type === 'end') {
          return { shouldEnd: true };
        }

        const targetWorkflow = action.workflowId
          ? resolveWorkflowReference({ ref: action.workflowId, ctx })
          : undefined;

        if (action.workflowId && !targetWorkflow) {
          return failStepWithActionError(
            `Workflow ${red(action.workflowId)} referenced in the ${type} action of step ${red(
              stepId
            )} is not found.`
          );
        }
        const targetCtx =
          action.workflowId && targetWorkflow
            ? await resolveWorkflowContext(
                action.workflowId,
                targetWorkflow,
                ctx,
                ctx.options.config
              )
            : { ...ctx, executedSteps: [] };

        const targetStep = action.stepId ? action.stepId : undefined;

        if (type === 'retry') {
          const { retryAfter, retryLimit = 1 } = action;
          const retryingStepId = `${workflowId}/${stepId}`;
          // a step that fails again inside its own retry target would run that target
          // again without end, so there it counts as out of retries
          const actionRetriesLeft =
            (targetWorkflow || targetStep) && retryingStepIds.includes(retryingStepId)
              ? 0
              : (retriesLeftByAction[actionIndex] ?? retryLimit);
          step.retriesLeft = actionRetriesLeft;
          if (actionRetriesLeft === 0) {
            continue;
          }

          if (retryAfter) {
            const retryWait =
              executionDeadline === undefined
                ? retryAfter
                : Math.min(retryAfter, Math.max(executionDeadline - Date.now(), 0) / 1000);
            await delay(retryWait);
            if (retryWait < retryAfter) {
              return {
                stepResult: endStepAtExecutionTimeout(step, ctx, retriesLeft),
                retriesLeft: actionRetriesLeft,
              };
            }
          }

          if (targetWorkflow || targetStep) {
            printActionsSeparator({
              stepId,
              actionName: action.name,
              kind,
              logger: ctx.options.logger,
            });
          }

          if (targetWorkflow) {
            let inputs: Record<string, unknown> | undefined;
            try {
              inputs = resolveActionInputs({ action, ctx: expressionCtx, step, workflowId });
            } catch (error) {
              return failStepWithActionError(
                error instanceof Error ? error.message : String(error)
              );
            }

            const stepWorkflowResult = await runWorkflow({
              workflowInput: targetWorkflow,
              ctx: targetCtx,
              inputs,
              skipLineSeparator: true,
              invocationContext: `Retry action for step ${stepId}`,
              executedStepsCount,
              retriesLeft: actionRetriesLeft - 1,
              retryingStepIds: [...retryingStepIds, retryingStepId],
            });
            ctx.executedSteps.push(stepWorkflowResult);
          } else if (targetStep) {
            const stepToRun = workflow?.steps.find((s) => s.stepId === targetStep) as Step;
            if (!stepToRun) {
              return failStepWithActionError(
                `Step ${targetStep} not found in workflow ${workflowId}`
              );
            }
            await runStep({
              step: stepToRun,
              ctx: targetCtx,
              workflowId,
              executedStepsCount,
              retryingStepIds: [...retryingStepIds, retryingStepId],
            });
          }

          ctx.options.logger.output(
            `\n  Retrying step ${blue(stepId)} (${retryLimit - actionRetriesLeft + 1}/${retryLimit})\n`
          );

          return {
            stepResult: await runStep({
              step,
              ctx,
              workflowId,
              retriesLeft,
              retriesLeftByAction: { ...retriesLeftByAction, [actionIndex]: actionRetriesLeft - 1 },
              retryingStepIds,
              executedStepsCount,
            }),
            retriesLeft: actionRetriesLeft,
          };
        } else if (type === 'goto') {
          if (!targetWorkflow && !targetStep) {
            return failStepWithActionError(
              'Either workflowId or stepId must be provided in goto action'
            );
          }

          if (targetWorkflow || targetStep) {
            printActionsSeparator({
              stepId,
              actionName: action.name,
              kind,
              logger: ctx.options.logger,
            });
          }

          let inputs: Record<string, unknown> | undefined;
          try {
            inputs = resolveActionInputs({ action, ctx: expressionCtx, step, workflowId });
          } catch (error) {
            return failStepWithActionError(error instanceof Error ? error.message : String(error));
          }

          const stepWorkflowResult = await runWorkflow({
            workflowInput: targetWorkflow || workflow,
            ctx: targetCtx,
            inputs,
            fromStepId: targetStep,
            skipLineSeparator: true,
            invocationContext: `Goto from step ${stepId}`,
            executedStepsCount,
          });
          ctx.executedSteps.push(stepWorkflowResult);
          return { shouldEnd: true };
        }
        // stop at first matching action
        break;
      }
    }

    if (kind === 'failure') {
      return { shouldEnd: true };
    }
  }
}

// A step action overrides the workflow action with the same name. The other workflow actions
// still apply, after the actions of the step.
function mergeActions<Action extends OnFailureObject | OnSuccessObject>(
  stepActions: (Action | ReusableObject)[] = [],
  workflowActions: (Action | ReusableObject)[] = [],
  ctx: TestContext
): Action[] {
  const resolveAction = (action: Action | ReusableObject) =>
    resolveReusableComponentItem(action, ctx) as Action;
  const resolvedStepActions = stepActions.map(resolveAction);
  const overriddenNames = new Set(resolvedStepActions.map(({ name }) => name));

  return [
    ...resolvedStepActions,
    ...workflowActions.map(resolveAction).filter(({ name }) => !overriddenNames.has(name)),
  ];
}

function endStepAtExecutionTimeout(
  step: Step,
  ctx: TestContext,
  retriesLeft: number | undefined
): { shouldEnd: boolean } {
  const timeoutCheck: Check = {
    name: CHECKS.GLOBAL_TIMEOUT_ERROR,
    message: `Global Respect timer reached`,
    passed: false,
    severity: ctx.severity['GLOBAL_TIMEOUT_ERROR'],
  };
  if (ctx.executedSteps.includes(step)) {
    // the attempt that sent the request is registered and printed: it becomes the result of the step
    step.retriesLeft = retriesLeft;
    step.checks.push(timeoutCheck);
    printUnknownStep({ ...step, checks: [timeoutCheck] }, ctx.options.logger);
  } else {
    const timedOutStep = { ...step, retriesLeft, checks: [...step.checks, timeoutCheck] };
    ctx.executedSteps.push(timedOutStep);
    printUnknownStep(timedOutStep, ctx.options.logger);
  }
  return { shouldEnd: true };
}

// Only a Selector Object, also one nested in an object or a list, goes to the evaluator that
// supports it. Every other value is evaluated as before.
function evaluateWorkflowInput(value: unknown, ctx: TestContext): unknown {
  if (isSelectorObject(value)) {
    return evaluateRuntimeExpressionPayload({
      payload: value,
      context: createRuntimeExpressionCtx({ ctx }),
      logger: ctx.options.logger,
    });
  } else if (Array.isArray(value)) {
    return value.map((item) => evaluateWorkflowInput(item, ctx));
  } else if (isPlainObject(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, evaluateWorkflowInput(item, ctx)])
    );
  }

  return getValueFromContext({ value, ctx, logger: ctx.options.logger });
}

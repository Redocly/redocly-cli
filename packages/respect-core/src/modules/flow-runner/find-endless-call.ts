import type { ExecutedStepsCount, TestContext, WorkflowCall } from '../../types.js';

/**
 * Returns the ids of the workflows that call each other without end, or `undefined`.
 *
 * A workflow can call itself: a workflow that loads the next page does. Its request steps count
 * towards `maxSteps`, which stops the run. A call that repeats before any request step runs has
 * no such limit, and nothing has changed that could end it.
 */
export function findEndlessCall({
  callStack,
  ctx,
  workflowId,
  fromStepId,
  executedStepsCount,
}: {
  callStack: WorkflowCall[];
  // the context the called workflow runs in
  ctx: TestContext;
  workflowId: string | undefined;
  fromStepId?: string;
  executedStepsCount: ExecutedStepsCount;
}): string[] | undefined {
  const firstCallIndex = callStack.findIndex(
    (call) =>
      call.workflowId === workflowId &&
      call.fromStepId === fromStepId &&
      call.filePath === ctx.options.filePath &&
      call.executedSteps === executedStepsCount.value
  );
  if (!workflowId || firstCallIndex === -1) {
    return undefined;
  }

  return [...callStack.slice(firstCallIndex).map((call) => call.workflowId), workflowId];
}

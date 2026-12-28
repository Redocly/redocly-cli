import type { RunFileResult, TestContext, WorkflowExecutionResult } from '../../types.js';
import { resolveSourceDescriptionUrl } from '../description-parser/index.js';
import { isLocation } from './get-server-url.js';
import { formatCliInputs } from './inputs/index.js';
import { isWorkflowExecutionResult } from './runner.js';

// The keys of the `server` option that name no API description of the Arazzo files that ran.
export function getUnmatchedServerOverrides(
  server: string | string[] | undefined,
  filesResult: Pick<RunFileResult, 'ctx' | 'executedWorkflows'>[]
): string[] {
  const contexts = filesResult.flatMap(({ ctx, executedWorkflows }) => [
    ctx,
    ...getWorkflowContexts(executedWorkflows),
  ]);

  return Object.keys(formatCliInputs(server)).filter(
    (key) => !contexts.some((ctx) => matchesApiDescription(key, ctx))
  );
}

// A workflow of another Arazzo file runs with the source descriptions of that file.
function getWorkflowContexts(workflows: WorkflowExecutionResult[]): TestContext[] {
  return workflows.flatMap(({ ctx, executedSteps }) => [
    ctx,
    ...getWorkflowContexts(executedSteps.filter(isWorkflowExecutionResult)),
  ]);
}

function matchesApiDescription(key: string, ctx: TestContext): boolean {
  return (ctx.sourceDescriptions ?? []).some(
    (sourceDescription) =>
      sourceDescription.type === 'openapi' &&
      (sourceDescription.name === key ||
        isLocation(key, resolveSourceDescriptionUrl(sourceDescription, ctx), ctx))
  );
}

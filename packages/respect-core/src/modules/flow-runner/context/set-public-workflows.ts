import type { Workflow, PublicWorkflow, InputSchema } from '../../../types.js';
import { getDeclaredEnv, resolveInputValuesToSchema } from '../inputs/index.js';
import { getPublicSteps } from './set-public-steps.js';

export function getPublicWorkflows({
  workflows,
  inputs,
  env = {},
}: {
  workflows: Workflow[];
  inputs: Record<string, string>;
  env: Record<string, string>;
}): Record<string, PublicWorkflow> {
  const publicWorkflows = {} as Record<string, PublicWorkflow>;

  for (const workflow of workflows) {
    const workflowInputSchema = workflow.inputs;
    const mergedInputs = mergeWorkflowInputs({ inputs, workflowInputSchema, env });

    publicWorkflows[workflow.workflowId] = {
      steps: getPublicSteps(workflow.steps || []),
      inputs: workflowInputSchema ? mergedInputs : undefined,
      // the runner sets the evaluated outputs once the workflow has run
      outputs: undefined,
    };
  }

  return publicWorkflows;
}

export function mergeWorkflowInputs({
  inputs,
  workflowInputSchema,
  env,
  onInvalidInputs,
}: {
  inputs: Record<string, unknown> | undefined;
  workflowInputSchema: InputSchema | undefined;
  env: Record<string, string> | undefined;
  onInvalidInputs?: (problems: string) => void;
}) {
  if (!workflowInputSchema) {
    return {};
  }

  const checkInputs = (values: Record<string, unknown> | undefined) => {
    const problems: string[] = [];
    const result = resolveInputValuesToSchema(values, workflowInputSchema, (found) =>
      problems.push(...found)
    );
    return { result, problems };
  };

  const declaredEnv = getDeclaredEnv(env || {}, workflowInputSchema);
  const checkedWithEnv = declaredEnv && checkInputs({ ...inputs, env: declaredEnv });
  // The `env` has values when a variable is set or has a default.
  const { result, problems } =
    checkedWithEnv && Object.keys(checkedWithEnv.result.env).length > 0
      ? checkedWithEnv
      : checkInputs(inputs);

  // An absent `env` passes the check, so a required variable that is not set comes from the check
  // with an empty one.
  if (checkedWithEnv && result.env === undefined) {
    problems.push(...checkedWithEnv.problems.filter((text) => /^inputs\/env[/ ]/.test(text)));
  }

  if (problems.length > 0) {
    onInvalidInputs?.(problems.join(', '));
  }

  return result;
}

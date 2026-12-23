import type { Location } from '../../ref-utils.js';
import type { Arazzo1Rule } from '../../visitors.js';
import type { UserContext } from '../../walk.js';
import { findCycles } from '../utils.js';

export const NoEndlessWorkflowCalls: Arazzo1Rule = () => {
  // Only the first step of a workflow: a later step runs after a step that can end the workflow
  const firstStepCalls = new Map<string, Map<string, Location>>();
  let currentWorkflowId: string;

  return {
    Workflow: {
      enter(workflow) {
        // A workflow or a step can have a wrong type: this rule also runs on a description that `struct` rejects.
        currentWorkflowId = workflow?.workflowId;
      },
      // Nested, so the walker visits a step that two workflows share through $ref in each of them
      Step(step, { key, location }: UserContext) {
        if (key !== 0 || !step?.workflowId) return;
        // A step with `timeout` can fail and end the calls, and a step with `dependsOn` can run after a later step
        if (step.timeout !== undefined || step.dependsOn) return;

        firstStepCalls.set(
          currentWorkflowId,
          new Map([[step.workflowId, location.child(['workflowId'])]])
        );
      },
    },
    Root: {
      leave(_root, { report }: UserContext) {
        for (const cycle of findCycles(firstStepCalls)) {
          const [workflowId, calledWorkflowId] = cycle;
          report({
            message: `The workflow \`${workflowId}\` never ends, because its first step starts it again: ${cycle.join(' → ')}.`,
            location: firstStepCalls.get(workflowId)?.get(calledWorkflowId),
            reference: 'https://redocly.com/docs/cli/rules/arazzo/no-endless-workflow-calls',
          });
        }
      },
    },
  };
};

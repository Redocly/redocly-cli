import type { Location } from '../../ref-utils.js';
import type { Arazzo1Rule } from '../../visitors.js';
import type { UserContext } from '../../walk.js';
import { findCycles } from '../utils.js';

export const NoDependsOnCycles: Arazzo1Rule = () => {
  const workflowDependencies = new Map<string, Map<string, Location>>();
  // Only the steps with `dependsOn`: a step without it cannot be a part of a cycle.
  // A step is known by its reference: `$workflows.<workflowId>.steps.<stepId>`.
  const stepDependencies = new Map<string, Map<string, Location>>();
  // The ids for the message: a reference cannot be split into them, because an id can contain `.steps.`
  const stepIds = new Map<string, { workflowId: string; stepId: string }>();
  let currentWorkflowId: string;

  return {
    Workflow: {
      enter(workflow, { location }: UserContext) {
        // A workflow or a step can have a wrong type: this rule also runs on a description that `struct` rejects.
        currentWorkflowId = workflow?.workflowId;
        if (!Array.isArray(workflow?.dependsOn)) return;

        const dependencies = new Map<string, Location>();
        workflowDependencies.set(currentWorkflowId, dependencies);
        for (const [index, dependency] of workflow.dependsOn.entries()) {
          dependencies.set(dependency, location.child(['dependsOn', index]));
        }
      },
      // Nested, so the walker visits a step that two workflows share through $ref in each of them
      Step(step, { location }: UserContext) {
        if (!Array.isArray(step?.dependsOn)) return;

        const reference = `$workflows.${currentWorkflowId}.steps.${step.stepId}`;
        const dependencies = new Map<string, Location>();
        stepDependencies.set(reference, dependencies);
        stepIds.set(reference, { workflowId: currentWorkflowId, stepId: step.stepId });
        for (const [index, dependency] of step.dependsOn.entries()) {
          const dependencyLocation = location.child(['dependsOn', index]);
          // A dependency is a `stepId` of the current workflow or a reference to a step of another workflow.
          // Both links are kept: the one to a step that does not exist leads nowhere.
          dependencies.set(
            `$workflows.${currentWorkflowId}.steps.${dependency}`,
            dependencyLocation
          );
          dependencies.set(dependency, dependencyLocation);
        }
      },
    },
    Root: {
      leave(_root, { report }: UserContext) {
        for (const cycle of findCycles(workflowDependencies)) {
          const [workflowId, dependencyId] = cycle;
          report({
            message: `The workflow \`${workflowId}\` can never run, because it depends on itself: ${cycle.join(' → ')}.`,
            location: workflowDependencies.get(workflowId)?.get(dependencyId),
            reference: 'https://redocly.com/docs/cli/rules/arazzo/no-dependson-cycles',
          });
        }

        for (const cycle of findCycles(stepDependencies)) {
          const [reference, dependencyReference] = cycle;
          // A step of a cycle has `dependsOn`, so the `Step` visitor has stored its ids
          const { workflowId, stepId } = stepIds.get(reference)!;
          const chain = cycle.map((chainReference) => {
            const chainStep = stepIds.get(chainReference);
            return chainStep?.workflowId === workflowId ? chainStep.stepId : chainReference;
          });
          report({
            message: `The step \`${stepId}\` of the workflow \`${workflowId}\` can never run, because it depends on itself: ${chain.join(' → ')}.`,
            location: stepDependencies.get(reference)?.get(dependencyReference),
            reference: 'https://redocly.com/docs/cli/rules/arazzo/no-dependson-cycles',
          });
        }
      },
    },
  };
};

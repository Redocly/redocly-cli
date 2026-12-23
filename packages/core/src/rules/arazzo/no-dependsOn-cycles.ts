import type { Location } from '../../ref-utils.js';
import type { Arazzo1Rule } from '../../visitors.js';
import type { UserContext } from '../../walk.js';
import { findCycles } from '../utils.js';

type DependentStep = {
  workflowId: string;
  stepId: string;
  reference: string;
  dependsOn: string[];
  location: Location;
};

export const NoDependsOnCycles: Arazzo1Rule = () => {
  const workflowDependencies = new Map<string, Map<string, Location>>();
  // Only the steps with `dependsOn`: a step without it cannot be a part of a cycle
  const dependentSteps = new Map<string, DependentStep>();
  let currentWorkflowId: string;

  // The steps are linked when the walk ends: a step can depend on a step that is visited later.
  function getStepDependencies() {
    const stepDependencies = new Map<DependentStep, Map<DependentStep, Location>>();

    for (const step of dependentSteps.values()) {
      const dependencies = new Map<DependentStep, Location>();
      stepDependencies.set(step, dependencies);

      for (const [index, dependency] of step.dependsOn.entries()) {
        const dependencyStep =
          dependentSteps.get(`$workflows.${step.workflowId}.steps.${dependency}`) ??
          dependentSteps.get(dependency);
        if (dependencyStep) {
          dependencies.set(dependencyStep, step.location.child(['dependsOn', index]));
        }
      }
    }

    return stepDependencies;
  }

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

        const { stepId, dependsOn } = step;
        const reference = `$workflows.${currentWorkflowId}.steps.${stepId}`;
        dependentSteps.set(reference, {
          workflowId: currentWorkflowId,
          stepId,
          reference,
          dependsOn,
          location,
        });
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

        const stepDependencies = getStepDependencies();
        for (const cycle of findCycles(stepDependencies)) {
          const [step, dependency] = cycle;
          const chain = cycle.map(({ workflowId, stepId, reference }) =>
            workflowId === step.workflowId ? stepId : reference
          );
          report({
            message: `The step \`${step.stepId}\` of the workflow \`${step.workflowId}\` can never run, because it depends on itself: ${chain.join(' → ')}.`,
            location: stepDependencies.get(step)?.get(dependency),
            reference: 'https://redocly.com/docs/cli/rules/arazzo/no-dependson-cycles',
          });
        }
      },
    },
  };
};

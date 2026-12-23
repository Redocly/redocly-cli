import type { Location } from '../../ref-utils.js';
import type { Arazzo1Rule } from '../../visitors.js';
import type { UserContext } from '../../walk.js';
import { findCycles } from '../utils.js';

type DefinedStep = { workflowId: string; stepId: string; reference: string };

// A step of another workflow of the same description.
// An id can contain dots: the specification only recommends `[A-Za-z0-9_\-]+` for it.
const WORKFLOW_STEP_REFERENCE = /^\$workflows\.(.+?)\.steps\.(.+)$/;
// A step of a workflow of another Arazzo document
const SOURCE_DESCRIPTION_STEP_REFERENCE = /^\$sourceDescriptions\..+\..+\.steps\..+$/;

function getStepReference(workflowId: string, stepId: string) {
  return `$workflows.${workflowId}.steps.${stepId}`;
}

export const SpecStepDependsOnDefined: Arazzo1Rule = () => {
  const definedWorkflowIds = new Set<string>();
  const definedSteps = new Map<string, DefinedStep>();
  const dependenciesByStep = new Map<DefinedStep, Map<DefinedStep, Location>>();
  // A step is checked when the walk ends: the later steps and workflows are not visited yet.
  const deferredChecks: Array<() => void> = [];
  let currentWorkflowId: string;

  function checkDependencies(
    step: DefinedStep,
    dependsOn: string[],
    { report, location }: Pick<UserContext, 'report' | 'location'>
  ) {
    const dependencies = new Map<DefinedStep, Location>();
    dependenciesByStep.set(step, dependencies);

    for (const [index, dependency] of dependsOn.entries()) {
      if (typeof dependency !== 'string') continue;

      const dependencyLocation = location.child(['dependsOn', index]);
      const dependencyStep =
        definedSteps.get(getStepReference(step.workflowId, dependency)) ??
        definedSteps.get(dependency);
      if (dependencyStep) {
        dependencies.set(dependencyStep, dependencyLocation);
        continue;
      }
      // The `spec-sourceDescriptions-defined` rule checks the name of the source description,
      // and the steps of another Arazzo document are not loaded.
      if (SOURCE_DESCRIPTION_STEP_REFERENCE.test(dependency)) continue;

      const reportUndefined = (message: string) =>
        report({
          message,
          location: dependencyLocation,
          reference: 'https://redocly.com/docs/cli/rules/arazzo/spec-step-dependson-defined',
        });

      const workflowStepReference = dependency.match(WORKFLOW_STEP_REFERENCE);
      if (workflowStepReference) {
        const [, workflowId, stepId] = workflowStepReference;
        reportUndefined(
          definedWorkflowIds.has(workflowId)
            ? `The step \`${stepId}\` is not defined in the workflow \`${workflowId}\`.`
            : `The workflow \`${workflowId}\` is not defined in \`workflows\`.`
        );
      } else if (dependency.startsWith('$')) {
        reportUndefined(
          `The value \`${dependency}\` must be a \`stepId\` of the current workflow, or have the form \`$workflows.<workflowId>.steps.<stepId>\` or \`$sourceDescriptions.<name>.<workflowId>.steps.<stepId>\`.`
        );
      } else {
        reportUndefined(`The step \`${dependency}\` is not defined in the current workflow.`);
      }
    }
  }

  return {
    Workflow: {
      enter(workflow) {
        // A workflow or a step can have a wrong type: this rule also runs on a description that `struct` rejects.
        currentWorkflowId = workflow?.workflowId;
        definedWorkflowIds.add(currentWorkflowId);
      },
      // Nested, so the walker visits a step that two workflows share through $ref in each of them
      Step(step, { report, location }: UserContext) {
        if (!step) return;

        const { stepId, dependsOn } = step;
        const reference = getStepReference(currentWorkflowId, stepId);
        const definedStep = { workflowId: currentWorkflowId, stepId, reference };
        definedSteps.set(reference, definedStep);

        if (Array.isArray(dependsOn)) {
          deferredChecks.push(() =>
            checkDependencies(definedStep, dependsOn, { report, location })
          );
        }
      },
    },
    Root: {
      leave(_root, { report }: UserContext) {
        for (const check of deferredChecks) {
          check();
        }

        for (const cycle of findCycles(dependenciesByStep)) {
          const [step, dependency] = cycle;
          const chain = cycle.map(({ workflowId, stepId, reference }) =>
            workflowId === step.workflowId ? stepId : reference
          );
          report({
            message: `The step \`${step.stepId}\` can never run, because it depends on itself: ${chain.join(' → ')}.`,
            location: dependenciesByStep.get(step)?.get(dependency),
            reference: 'https://redocly.com/docs/cli/rules/arazzo/spec-step-dependson-defined',
          });
        }
      },
    },
  };
};

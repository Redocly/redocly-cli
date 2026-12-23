import type { Location } from '../../ref-utils.js';
import type { Arazzo1Rule } from '../../visitors.js';
import type { UserContext } from '../../walk.js';
import { findCycles } from '../utils.js';

export const WorkflowDependsOn: Arazzo1Rule = () => {
  const existingSourceDescriptions = new Set();
  const existingWorkflowIds = new Set();
  const dependenciesByWorkflow = new Map<string, Map<string, Location>>();

  return {
    SourceDescriptions: {
      enter(sourceDescriptions) {
        for (const sourceDescription of sourceDescriptions) {
          existingSourceDescriptions.add(sourceDescription?.name);
        }
      },
    },
    Workflows: {
      enter(workflows) {
        for (const workflow of workflows) {
          existingWorkflowIds.add(workflow?.workflowId);
        }
      },
    },
    Workflow: {
      leave(workflow, { report, location }: UserContext) {
        if (!workflow.dependsOn) return;

        const dependencies = new Map<string, Location>();
        dependenciesByWorkflow.set(workflow.workflowId, dependencies);

        for (const item of workflow.dependsOn) {
          if (typeof item !== 'string') continue;
          // Possible dependsOn workflow pattern: $sourceDescriptions.<name>.<workflowId>
          if (item.startsWith('$sourceDescriptions.')) {
            const sourceDescriptionName = item.split('.')[1];
            if (!existingSourceDescriptions.has(sourceDescriptionName)) {
              report({
                message: `SourceDescription ${sourceDescriptionName} must be defined in sourceDescriptions.`,
                location: location.child([`dependsOn`, workflow.dependsOn.indexOf(item)]),
                reference: 'https://redocly.com/docs/cli/rules/arazzo/workflow-dependson',
              });
            }
          }
          if (!item.startsWith('$sourceDescriptions') && !existingWorkflowIds.has(item)) {
            report({
              message: `Workflow ${item} must be defined in workflows.`,
              location: location.child([`dependsOn`, workflow.dependsOn.indexOf(item)]),
              reference: 'https://redocly.com/docs/cli/rules/arazzo/workflow-dependson',
            });
          }
          if (dependencies.has(item)) {
            report({
              message: 'Every workflow in dependsOn must be unique.',
              location: location.child([`dependsOn`]),
              reference: 'https://redocly.com/docs/cli/rules/arazzo/workflow-dependson',
            });
          }
          dependencies.set(item, location.child([`dependsOn`, workflow.dependsOn.indexOf(item)]));
        }
      },
    },
    Root: {
      leave(_root, { report }: UserContext) {
        for (const cycle of findCycles(dependenciesByWorkflow)) {
          const [workflowId, dependencyId] = cycle;
          report({
            message: `The workflow \`${workflowId}\` can never run, because it depends on itself: ${cycle.join(' → ')}.`,
            location: dependenciesByWorkflow.get(workflowId)?.get(dependencyId),
            reference: 'https://redocly.com/docs/cli/rules/arazzo/workflow-dependson',
          });
        }
      },
    },
  };
};

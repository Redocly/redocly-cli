import { isPlainObject } from '../../utils/is-plain-object.js';
import type { Arazzo1Rule } from '../../visitors.js';
import type { UserContext } from '../../walk.js';

// The path can go past the output name into the properties of its value, as in `events.0.dates`,
// and an output name can contain a dot
function isOutputDefined(definedKeys: string[], outputPath: string) {
  return definedKeys.some((key) => outputPath === key || outputPath.startsWith(`${key}.`));
}

export const OutputsDefined: Arazzo1Rule = () => {
  const definedWorkflowOutputs = new Map<string, string[]>();
  // stepId is unique only within a workflow, so each workflow has its own step outputs
  let workflowStepOutputs: Map<string, string[]> | undefined;
  // A reusable object in components belongs to no workflow, so its expressions are checked against the steps of every workflow
  const allStepOutputs = new Map<string, string[]>();

  // Store validation tasks to run after all outputs are collected
  const deferredValidationTasks: Array<() => void> = [];

  function deferCheck(value: unknown, ctx: UserContext) {
    const stepOutputs = workflowStepOutputs ?? allStepOutputs;
    deferredValidationTasks.push(() => {
      checkRuntimeExpressions(value, ctx, stepOutputs);
    });
  }

  // Match $workflows.{id}.outputs.{key} pattern
  function matchWorkflowOutput({
    value,
    report,
    location,
    path,
    definedWorkflowOutputs,
  }: {
    value: string;
    report: UserContext['report'];
    location: UserContext['location'];
    path: string[];
    definedWorkflowOutputs: Map<string, string[]>;
  }) {
    const workflowOutputPattern = /\$workflows\.([^.\s]+)\.outputs\.([\w-]+(?:\.[\w-]+)*)/g;
    let match;

    while ((match = workflowOutputPattern.exec(value)) !== null) {
      const [fullMatch, workflowId, outputPath] = match;
      const definedKeys = definedWorkflowOutputs.get(workflowId);

      if (!definedKeys) {
        report({
          message: `Workflow "${workflowId}" referenced in runtime expression "${fullMatch}" is not defined or has no outputs.`,
          location: location.child(path),
        });
      } else if (!isOutputDefined(definedKeys, outputPath)) {
        report({
          message: `Output key "${outputPath.split('.')[0]}" is not defined in workflow "${workflowId}". Available outputs: [ ${definedKeys.join(
            ', '
          )} ].`,
          location: location.child(path),
        });
      }
    }
  }

  // Match $steps.{id}.outputs.{key} pattern
  function matchStepOutput({
    value,
    report,
    location,
    path,
    definedStepOutputs,
  }: {
    value: string;
    report: UserContext['report'];
    location: UserContext['location'];
    path: string[];
    definedStepOutputs: Map<string, string[]>;
  }) {
    const stepOutputPattern = /\$steps\.([^.\s]+)\.outputs\.([\w-]+(?:\.[\w-]+)*)/g;
    let match;

    while ((match = stepOutputPattern.exec(value)) !== null) {
      const [fullMatch, stepId, outputPath] = match;
      const definedKeys = definedStepOutputs.get(stepId);

      if (!definedKeys) {
        report({
          message: `Step "${stepId}" referenced in runtime expression "${fullMatch}" is not defined or has no outputs.`,
          location: location.child(path),
        });
      } else if (!isOutputDefined(definedKeys, outputPath)) {
        report({
          message: `Output key "${outputPath.split('.')[0]}" is not defined in step "${stepId}". Available outputs: [ ${definedKeys.join(
            ', '
          )} ].`,
          location: location.child(path),
        });
      }
    }
  }

  function checkRuntimeExpressions(
    value: unknown,
    ctx: UserContext,
    stepOutputs: Map<string, string[]>,
    path: string[] = []
  ) {
    if (typeof value === 'string') {
      matchWorkflowOutput({
        value,
        report: ctx.report,
        location: ctx.location,
        path,
        definedWorkflowOutputs,
      });
      matchStepOutput({
        value,
        report: ctx.report,
        location: ctx.location,
        path,
        definedStepOutputs: stepOutputs,
      });
    } else if (isPlainObject(value) || Array.isArray(value)) {
      for (const [key, val] of Object.entries(value)) {
        checkRuntimeExpressions(val, ctx, stepOutputs, [...path, key]);
      }
    }
  }

  return {
    Workflow: {
      enter(workflow, { report: _report, location: _location }: UserContext) {
        workflowStepOutputs = new Map<string, string[]>();
        if (!workflow.outputs) return;
        definedWorkflowOutputs.set(workflow.workflowId, Object.keys(workflow.outputs));
      },
      leave() {
        workflowStepOutputs = undefined;
      },
      // Nested, so the walker visits a step that two workflows share through $ref in each of them
      Step(step) {
        if (!step.outputs) return;
        const keys = Object.keys(step.outputs);
        workflowStepOutputs?.set(step.stepId, keys);
        const knownKeys = allStepOutputs.get(step.stepId) ?? [];
        allStepOutputs.set(step.stepId, [
          ...knownKeys,
          ...keys.filter((key) => !knownKeys.includes(key)),
        ]);
      },
    },

    Parameters: {
      enter(parameters, ctx: UserContext) {
        deferCheck(parameters, ctx);
      },
    },

    // success and failure action parameters, added in Arazzo 1.1
    ActionParameters: {
      enter(parameters, ctx: UserContext) {
        deferCheck(parameters, ctx);
      },
    },

    RequestBody: {
      enter(requestBody, ctx: UserContext) {
        deferCheck(requestBody, ctx);
      },
    },

    CriterionObject: {
      enter(criteria, ctx: UserContext) {
        deferCheck(criteria.context, ctx);
        deferCheck(criteria.condition, ctx);
      },
    },

    Outputs: {
      enter(outputs, ctx: UserContext) {
        deferCheck(outputs, ctx);
      },
    },

    ExtendedSecurity: {
      enter(extendedSecurity, ctx: UserContext) {
        deferCheck(extendedSecurity, ctx);
      },
    },

    ExtendedOperation: {
      enter(extendedOperation, ctx: UserContext) {
        deferCheck(extendedOperation, ctx);
      },
    },

    Root: {
      leave() {
        // Run all deferred validations after all outputs are collected
        for (const task of deferredValidationTasks) {
          task();
        }
      },
    },
  };
};

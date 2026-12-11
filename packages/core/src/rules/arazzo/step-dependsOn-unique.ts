import type { Arazzo1Rule } from '../../visitors.js';

export const StepDependsOnUnique: Arazzo1Rule = () => {
  return {
    Step(step, { report, location }) {
      // A `dependsOn` can have a wrong type: this rule also runs on a description that `struct` rejects.
      if (!Array.isArray(step.dependsOn)) return;

      for (const [index, dependency] of step.dependsOn.entries()) {
        if (step.dependsOn.indexOf(dependency) !== index) {
          report({
            message: `The step \`${dependency}\` must be listed only once in \`dependsOn\`.`,
            location: location.child(['dependsOn', index]),
            reference: 'https://redocly.com/docs/cli/rules/arazzo/step-dependson-unique',
          });
        }
      }
    },
  };
};

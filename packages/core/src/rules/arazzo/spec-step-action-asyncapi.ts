import type { Arazzo1Rule } from '../../visitors.js';
import type { UserContext } from '../../walk.js';

export const SpecStepActionAsyncapi: Arazzo1Rule = () => {
  return {
    Step: {
      enter(step, { report, location }: UserContext) {
        if (step.workflowId === undefined || step.action === undefined) return;

        report({
          message:
            'The `action` field applies only to AsyncAPI steps. Remove it from the step that uses `workflowId`.',
          location: location.child(['action']).key(),
          reference: 'https://redocly.com/docs/cli/rules/arazzo/spec-step-action-asyncapi',
        });
      },
    },
  };
};

import type { Arazzo1Rule } from '../../visitors.js';

export const SpecStepCorrelationIdReceive: Arazzo1Rule = () => {
  return {
    Step(step, { report, location }) {
      if (step.correlationId === undefined || step.action === 'receive') return;

      report({
        message: 'The `correlationId` field applies only to a step with `action: receive`.',
        location: location.child(['correlationId']).key(),
        reference: 'https://redocly.com/docs/cli/rules/arazzo/spec-step-correlationid-receive',
      });
    },
  };
};

import type { SourceDescription } from '../../typings/arazzo.js';
import type { Arazzo1Rule } from '../../visitors.js';
import { getArazzoStepSourceType } from '../utils.js';

export const SpecStepCorrelationIdReceive: Arazzo1Rule = () => {
  let sourceDescriptions: SourceDescription[] = [];

  return {
    SourceDescriptions(definedSourceDescriptions) {
      // The value can have a wrong type: this rule also runs on a description that `struct` rejects.
      if (Array.isArray(definedSourceDescriptions)) sourceDescriptions = definedSourceDescriptions;
    },
    Step(step, { report, location, specVersion }) {
      // `correlationId` was added in Arazzo 1.1: `struct` reports it in a 1.0 step
      if (specVersion === 'arazzo1' || step.correlationId === undefined) return;

      const sourceType = getArazzoStepSourceType(step, sourceDescriptions);
      if (step.action === 'receive' && sourceType !== 'openapi' && sourceType !== 'arazzo') return;

      report({
        message: 'The `correlationId` field applies only to AsyncAPI steps with `action: receive`.',
        location: location.child(['correlationId']).key(),
        reference: 'https://redocly.com/docs/cli/rules/arazzo/spec-step-correlationid-receive',
      });
    },
  };
};

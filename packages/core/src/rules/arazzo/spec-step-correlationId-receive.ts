import type { SourceDescription } from '../../typings/arazzo.js';
import type { Arazzo1Rule } from '../../visitors.js';
import { getArazzoStepSourceType } from '../utils.js';

const REFERENCE = 'https://redocly.com/docs/cli/rules/arazzo/spec-step-correlationid-receive';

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

      if (sourceType === 'openapi' || sourceType === 'arazzo') {
        report({
          message:
            'The `correlationId` field applies only to AsyncAPI steps with `action: receive`. Remove it from a step that runs a workflow or calls an OpenAPI operation.',
          location: location.child(['correlationId']).key(),
          reference: REFERENCE,
        });
        return;
      }

      if (step.action === 'receive') return;

      report({
        message: 'The `correlationId` field applies only to a step with `action: receive`.',
        location: location.child(['correlationId']).key(),
        reference: REFERENCE,
      });
    },
  };
};

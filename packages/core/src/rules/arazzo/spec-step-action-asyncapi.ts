import type { SourceDescription } from '../../typings/arazzo.js';
import type { Arazzo1Rule } from '../../visitors.js';
import { getArazzoStepSourceType } from '../utils.js';

const REFERENCE = 'https://redocly.com/docs/cli/rules/arazzo/spec-step-action-asyncapi';

export const SpecStepActionAsyncapi: Arazzo1Rule = () => {
  let sourceDescriptions: SourceDescription[] = [];

  return {
    SourceDescriptions(definedSourceDescriptions) {
      // The value can have a wrong type: this rule also runs on a description that `struct` rejects.
      if (Array.isArray(definedSourceDescriptions)) sourceDescriptions = definedSourceDescriptions;
    },
    Step(step, { report, location, specVersion }) {
      // `action` was added in Arazzo 1.1: `struct` reports it in a 1.0 step
      if (specVersion === 'arazzo1') return;

      const sourceType = getArazzoStepSourceType(step, sourceDescriptions);

      if (step.action !== undefined) {
        if (sourceType !== 'openapi' && sourceType !== 'arazzo') return;

        report({
          message:
            'The `action` field applies only to AsyncAPI steps. Remove it from a step that runs a workflow or calls an OpenAPI operation.',
          location: location.child(['action']).key(),
          reference: REFERENCE,
        });
        return;
      }

      // `struct` reports a step with a `channelPath` and no `action`
      if (typeof step.operationId !== 'string' || sourceType !== 'asyncapi') return;

      report({
        message:
          'A step that calls an AsyncAPI operation must have the `action` field. Add `action: send` or `action: receive`.',
        location: location.child(['operationId']).key(),
        reference: REFERENCE,
      });
    },
  };
};

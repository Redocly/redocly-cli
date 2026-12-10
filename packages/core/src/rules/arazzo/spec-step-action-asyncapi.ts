import type { SourceDescription } from '../../typings/arazzo.js';
import type { Arazzo1Rule } from '../../visitors.js';
import type { UserContext } from '../../walk.js';
import { getArazzoStepSourceType } from '../utils.js';

export const SpecStepActionAsyncapi: Arazzo1Rule = () => {
  let sourceDescriptions: SourceDescription[] = [];

  return {
    SourceDescriptions(definedSourceDescriptions) {
      // The value can have a wrong type: this rule also runs on a description that `struct` rejects.
      if (Array.isArray(definedSourceDescriptions)) sourceDescriptions = definedSourceDescriptions;
    },
    Step: {
      enter(step, { report, location }: UserContext) {
        if (step.action === undefined) return;

        const sourceType = getArazzoStepSourceType(step, sourceDescriptions);
        if (sourceType !== 'openapi' && sourceType !== 'arazzo') return;

        report({
          message:
            'The `action` field applies only to AsyncAPI steps. Remove it from a step that runs a workflow or calls an OpenAPI operation.',
          location: location.child(['action']).key(),
          reference: 'https://redocly.com/docs/cli/rules/arazzo/spec-step-action-asyncapi',
        });
      },
    },
  };
};
